import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FilePenLine,
  GraduationCap,
  Keyboard,
  Layers,
  Lightbulb,
  ListChecks,
  Mic,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Tv,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VocabItem, getWordKey, inferVocabPos, VocabPos } from '../data/vocab';
import { useWordEnrichment } from '../data/vocabEnrichments';
import { getRelatedGrammarLessons } from '../data/wordGrammarLinks';
import { LearningStore, StudyRating } from '../store/useLearningStore';
import { buildGatedQuizQuestion, GatedQuizResult } from '../utils/distractorGate';
import {
  buildSentenceCloze,
  checkClozeAnswer,
  SentenceClozeItem,
} from '../utils/sentenceCloze';
import {
  classifyWordError,
  ERROR_TAG_LIST,
  ERROR_TAG_META,
  ErrorTag,
} from '../utils/errorClassifier';
import { checkSpellingAnswer, speakKorean } from '../utils/tts';
import {
  analyzeKoreanPhonetics,
  buildSpellingHint,
  diffKoreanSpelling,
  extractPrimarySpellTarget,
} from '../utils/koreanPhonetics';
import { StudyMode } from './ReviewHome';

interface StudySessionProps {
  store: LearningStore;
  category: string;
  onlyHard: boolean;
  initialMode: StudyMode;
  customWords?: VocabItem[];
  customTitle?: string;
  onExit: () => void;
  onGoVideos: () => void;
  onOpenGrammarLesson?: (lessonId: string) => void;
}

interface DeckEntry {
  word: VocabItem;
  isRetry?: boolean;
}

interface HistorySnapshot {
  index: number;
  storeSnap: string;
  score: number;
  total: number;
  judgedIndices: number[];
  deck: DeckEntry[];
  passedWords: string[];
  requeueCounts: Record<string, number>;
}

const POS_LABEL: Record<VocabPos, string> = {
  verb_adj: '谓词（动/形）',
  grammar: '助词 / 语法',
  phrase: '常用句 / 短语',
  adverb: '副词 / 连词',
  noun: '名词 / 体词',
};

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const StudySession: React.FC<StudySessionProps> = ({
  store,
  category,
  onlyHard,
  initialMode,
  customWords,
  customTitle,
  onExit,
  onGoVideos,
  onOpenGrammarLesson,
}) => {
  const {
    state,
    allVocab,
    hardSet,
    masteredSet,
    todayDoneSet,
    todayStats,
    isDark,
    toggleDarkMode,
    rateWord,
    toggleWordErrorTag,
    getSnapshot,
    restoreSnapshot,
    setWordNote,
    updateSettings,
    showToast,
  } = store;

  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [deck, setDeck] = useState<DeckEntry[]>([]);
  const [sessionId, setSessionId] = useState(0);
  const [sessionUniqueTotal, setSessionUniqueTotal] = useState(0);
  const [passedWords, setPassedWords] = useState<string[]>([]);
  const [requeueCounts, setRequeueCounts] = useState<Record<string, number>>({});
  const [requeuedThisCard, setRequeuedThisCard] = useState(false);
  const [lastErrorTags, setLastErrorTags] = useState<ErrorTag[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [pendingRating, setPendingRating] = useState<StudyRating | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [score, setScore] = useState(0);
  const [total, setTotal] = useState(0);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);

  // P1 #5 Fix: Track which deck indices have already been scored to forbid double-counting on mode switch
  const [judgedIndices, setJudgedIndices] = useState<number[]>([]);
  // Item 5 Fix: Keep the current word on mode switch and show a clear free-practice hint if already scored
  const [practiceSwitched, setPracticeSwitched] = useState(false);

  // Quiz state (Requirement 1: Strict Distractor Quality Gate)
  const [quizGate, setQuizGate] = useState<GatedQuizResult | null>(null);
  const [pickedOption, setPickedOption] = useState<number | null>(null);

  // Example-sentence Cloze state (Requirement 4)
  const [clozeInput, setClozeInput] = useState('');
  const [clozePickMode, setClozePickMode] = useState(false);
  const [clozeResult, setClozeResult] = useState<{
    ok: boolean;
    value: string;
    gaveUp: boolean;
  } | null>(null);
  const clozeInputRef = useRef<HTMLInputElement>(null);

  // Blind Dictation state (Requirement 4)
  const [dictShowZh, setDictShowZh] = useState(false);

  // Spell & Dictation shared input state (P1 #7: Progressive hints + syllable diff + mandatory correction)
  const [spellInput, setSpellInput] = useState('');
  const [spellHintLevel, setSpellHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [spellResult, setSpellResult] = useState<{
    ok: boolean;
    value: string;
    gaveUp: boolean;
  } | null>(null);
  const [correctionInput, setCorrectionInput] = useState('');
  const [correctionDone, setCorrectionDone] = useState(false);
  const spellInputRef = useRef<HTMLInputElement>(null);
  const correctionInputRef = useRef<HTMLInputElement>(null);

  // Mnemonic note editing
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  const buildDeck = useCallback(() => {
    let filtered: VocabItem[];
    if (customWords && customWords.length > 0) {
      const nonMastered = customWords.filter((w) => !masteredSet.has(getWordKey(w)));
      const notDoneToday = nonMastered.filter((w) => !todayDoneSet.has(getWordKey(w)));
      filtered = notDoneToday.length > 0 ? notDoneToday : nonMastered;
    } else {
      const planSet = new Set(state.todayPlan.words);
      const baseFiltered = allVocab.filter((w) => {
        const k = getWordKey(w);
        if (masteredSet.has(k)) return false;
        if (onlyHard && !hardSet.has(k)) return false;
        if (category === '今日') {
          return planSet.has(k) && !todayDoneSet.has(k);
        }
        if (category === '全部') return true;
        return w.category === category;
      });
      if (category !== '今日' && !onlyHard) {
        const notDoneToday = baseFiltered.filter((w) => !todayDoneSet.has(getWordKey(w)));
        filtered = notDoneToday.length > 0 ? notDoneToday : baseFiltered;
      } else {
        filtered = baseFiltered;
      }
    }
    const shuffled: DeckEntry[] = shuffleArray(filtered).map((word) => ({ word }));
    setDeck(shuffled);
    setSessionUniqueTotal(shuffled.length);
    setPassedWords([]);
    setRequeueCounts({});
    setRequeuedThisCard(false);
    setLastErrorTags([]);
    setSessionId((s) => s + 1);
    setIndex(0);
    setRevealed(false);
    setPendingRating(null);
    setScore(0);
    setTotal(0);
    setHistory([]);
    setJudgedIndices([]);
    setPracticeSwitched(false);
    setPickedOption(null);
    setClozeInput('');
    setClozeResult(null);
    setSpellInput('');
    setSpellHintLevel(0);
    setSpellResult(null);
    setCorrectionInput('');
    setCorrectionDone(false);
    setEditingNote(false);
  }, [
    allVocab,
    category,
    onlyHard,
    customWords,
    state.todayPlan.words,
    masteredSet,
    hardSet,
    todayDoneSet,
  ]);

  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      buildDeck();
    }
  }, [buildDeck]);

  const currentEntry = deck[index] || null;
  const currentWord = currentEntry?.word || null;
  const currentWordKey = currentWord ? getWordKey(currentWord) : '';
  const isCurrentRetry = Boolean(currentEntry?.isRetry);
  const enrichment = useWordEnrichment(currentWord);
  const phonetics = useMemo(
    () => (currentWord ? analyzeKoreanPhonetics(currentWord.korean) : null),
    [currentWord]
  );
  const relatedGrammar = useMemo(
    () => (currentWord ? getRelatedGrammarLessons(currentWord.korean) : []),
    [currentWord]
  );
  const siblingSenses = useMemo(() => {
    if (!currentWord || !currentWord.senseTotal || currentWord.senseTotal <= 1) return [];
    return allVocab
      .filter((w) => w.korean === currentWord.korean)
      .sort((a, b) => (a.senseIndex || 0) - (b.senseIndex || 0));
  }, [currentWord, allVocab]);
  const currentPos = useMemo(
    () => (currentWord ? inferVocabPos(currentWord) : 'noun'),
    [currentWord]
  );
  const currentCloze: SentenceClozeItem | null = useMemo(
    () => (currentWord ? buildSentenceCloze(currentWord, enrichment, allVocab) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentWordKey, enrichment?.exKr]
  );

  // Reset per-word transient UI state ONLY when deck index or session changes (NOT on future re-queue insertions!)
  useEffect(() => {
    if (!currentWord) return;
    setRevealed(false);
    setPendingRating(null);
    setPracticeSwitched(false);
    setRequeuedThisCard(false);
    setLastErrorTags([]);
    setPickedOption(null);
    setClozeInput('');
    setClozeResult(null);
    setSpellInput('');
    setSpellHintLevel(0);
    setSpellResult(null);
    setCorrectionInput('');
    setCorrectionDone(false);
    setEditingNote(false);
    setNoteDraft(state.notes[currentWordKey] || state.notes[currentWord.korean] || '');

    setQuizGate(buildGatedQuizQuestion(currentWord, allVocab));

    if (mode === 'dictation' || (state.settings.autoSpeak && mode !== 'spell' && mode !== 'cloze')) {
      speakKorean(currentWord.korean, {
        rate: state.settings.speechRate,
        quiet: true,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
      });
    }
    if (mode === 'spell' || mode === 'dictation') {
      setTimeout(() => spellInputRef.current?.focus(), 60);
    } else if (mode === 'cloze') {
      setTimeout(() => clozeInputRef.current?.focus(), 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, sessionId]);

  // Mode switch handler: ALWAYS keep current word (never skip silently!) and prevent double-scoring
  const handleSwitchMode = useCallback(
    (nextMode: StudyMode) => {
      if (nextMode === mode) return;
      const alreadyJudged = judgedIndices.includes(index);

      setMode(nextMode);
      setRevealed(false);
      setPendingRating(null);
      setPickedOption(null);
      setClozeInput('');
      setClozeResult(null);
      setSpellInput('');
      setSpellHintLevel(0);
      setSpellResult(null);
      setCorrectionInput('');
      setCorrectionDone(false);

      if (alreadyJudged) {
        setPracticeSwitched(true);
        showToast('已切换题型，保留当前词继续巩固（不重复计分）');
      } else {
        setPracticeSwitched(false);
      }

      if (nextMode === 'dictation' && currentWord) {
        speakKorean(currentWord.korean, {
          rate: state.settings.speechRate,
          quiet: true,
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
        });
      }
      if (nextMode === 'spell' || nextMode === 'dictation') {
        setTimeout(() => spellInputRef.current?.focus(), 60);
      } else if (nextMode === 'cloze') {
        setTimeout(() => clozeInputRef.current?.focus(), 60);
      }
    },
    [mode, judgedIndices, index, currentWord, state.settings.speechRate, showToast]
  );

  const playAudio = useCallback(
    (rateOverride?: number, textOverride?: string) => {
      const targetText = textOverride || currentWord?.korean;
      if (!targetText) return;
      speakKorean(targetText, {
        rate: rateOverride ?? state.settings.speechRate,
        quiet: false,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onToast: showToast,
      });
    },
    [currentWord, state.settings.speechRate, showToast]
  );

  const pushHistory = useCallback(() => {
    const snap = getSnapshot();
    setHistory((prev) => {
      const next = [
        ...prev,
        {
          index,
          storeSnap: snap,
          score,
          total,
          judgedIndices: [...judgedIndices],
          deck: [...deck],
          passedWords: [...passedWords],
          requeueCounts: { ...requeueCounts },
        },
      ];
      return next.length > 40 ? next.slice(next.length - 40) : next;
    });
  }, [getSnapshot, index, score, total, judgedIndices, deck, passedWords, requeueCounts]);

  const handleGoBack = useCallback(() => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    restoreSnapshot(last.storeSnap);
    setDeck(last.deck);
    setPassedWords(last.passedWords);
    setRequeueCounts(last.requeueCounts);
    setIndex(last.index);
    setScore(last.score);
    setTotal(last.total);
    setJudgedIndices(last.judgedIndices);
    setRevealed(false);
    setPendingRating(null);
    setRequeuedThisCard(false);
    setLastErrorTags([]);
    setPickedOption(null);
    setClozeResult(null);
    setSpellResult(null);
    setCorrectionInput('');
    setCorrectionDone(false);
    showToast('已撤回到上一个单词');
  }, [history, restoreSnapshot, showToast]);

  const advanceNext = useCallback(() => {
    setIndex((i) => i + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  /** MaiMemo authentic in-session re-queueing for fuzzy/forgot words (max 2 retries per word) */
  const requeueForReview = useCallback(
    (word: VocabItem, offset: number): boolean => {
      const wKey = getWordKey(word);
      const used = requeueCounts[wKey] || 0;
      if (used >= 2) {
        setRequeuedThisCard(false);
        return false;
      }
      setRequeueCounts((prev) => ({ ...prev, [wKey]: (prev[wKey] || 0) + 1 }));
      setDeck((prev) => {
        const next = [...prev];
        const insertAt = Math.min(next.length, index + Math.max(2, offset));
        next.splice(insertAt, 0, { word, isRetry: true });
        return next;
      });
      setRequeuedThisCard(true);
      return true;
    },
    [requeueCounts, index]
  );

  // Flashcard MaiMemo 3-button rating
  const handleCardJudge = useCallback(
    (rating: StudyRating) => {
      if (!currentWord) return;
      const wKey = getWordKey(currentWord);
      if (judgedIndices.includes(index)) {
        if (rating === 'master') {
          rateWord(wKey, 'master');
          setPassedWords((prev) => (prev.includes(wKey) ? prev : [...prev, wKey]));
          showToast(`已斩「${currentWord.korean}」，今后不再出现`);
          advanceNext();
          return;
        }
        if (!revealed) {
          setRevealed(true);
          setPendingRating(rating);
        } else {
          advanceNext();
        }
        return;
      }
      pushHistory();
      const errTags =
        rating === 'fuzzy' || rating === 'forgot'
          ? classifyWordError({ word: currentWord, mode: 'card', phonetics })
          : undefined;
      rateWord(wKey, rating, errTags);
      setJudgedIndices((prev) => [...prev, index]);
      setTotal((t) => t + 1);
      if (rating === 'know' || rating === 'master') {
        setScore((s) => s + 1);
        setLastErrorTags([]);
        setPassedWords((prev) => (prev.includes(wKey) ? prev : [...prev, wKey]));
      } else {
        setLastErrorTags(errTags || ['meaning']);
        setPassedWords((prev) => prev.filter((k) => k !== wKey));
        requeueForReview(currentWord, rating === 'forgot' ? 3 : 5);
      }

      if (rating === 'master') {
        showToast(`已斩「${currentWord.korean}」，今后不再出现`);
        advanceNext();
        return;
      }

      if (!revealed) {
        setRevealed(true);
        setPendingRating(rating);
      } else {
        advanceNext();
      }
    },
    [
      currentWord,
      judgedIndices,
      index,
      pushHistory,
      phonetics,
      rateWord,
      requeueForReview,
      revealed,
      advanceNext,
      showToast,
    ]
  );

  // Regret button after clicking 认识
  const handleRegretKnow = useCallback(() => {
    if (!currentWord || pendingRating !== 'know') return;
    const wKey = getWordKey(currentWord);
    const errTags = classifyWordError({ word: currentWord, mode: 'card', phonetics });
    rateWord(wKey, 'forgot', errTags);
    setScore((s) => Math.max(0, s - 1));
    setPassedWords((prev) => prev.filter((k) => k !== wKey));
    setLastErrorTags(errTags);
    requeueForReview(currentWord, 3);
    setPendingRating('forgot');
    showToast('已更正为「忘记」，自动归类错因并回流巩固');
  }, [currentWord, pendingRating, phonetics, rateWord, requeueForReview, showToast]);

  // Quiz answer (powered by Strict Distractor Quality Gate!)
  const handlePickQuiz = useCallback(
    (optIndex: number) => {
      if (!currentWord || !quizGate?.passed || pickedOption !== null) {
        return;
      }
      setPickedOption(optIndex);
      if (judgedIndices.includes(index)) {
        // Free practice after switching mode on an already-scored word: show feedback without double-counting!
        return;
      }
      pushHistory();
      setJudgedIndices((prev) => [...prev, index]);
      setTotal((t) => t + 1);
      const wKey = getWordKey(currentWord);
      const isOk = optIndex === quizGate.correctIndex;
      if (isOk) {
        setScore((s) => s + 1);
        setLastErrorTags([]);
        setPassedWords((prev) => (prev.includes(wKey) ? prev : [...prev, wKey]));
        rateWord(wKey, 'know');
      } else {
        const errTags = classifyWordError({ word: currentWord, mode: 'quiz', phonetics });
        setLastErrorTags(errTags);
        setPassedWords((prev) => prev.filter((k) => k !== wKey));
        requeueForReview(currentWord, 3);
        rateWord(wKey, 'forgot', errTags);
      }
    },
    [
      currentWord,
      quizGate,
      pickedOption,
      judgedIndices,
      index,
      pushHistory,
      phonetics,
      rateWord,
      requeueForReview,
    ]
  );

  // Example-Sentence Cloze submit (typed OR 4-choice particle/word pick)
  const handleCheckCloze = useCallback(
    (overrideVal?: string, giveUp = false) => {
      if (!currentWord || !currentCloze || clozeResult !== null) {
        return;
      }
      const val = giveUp ? '' : (overrideVal ?? clozeInput);
      const ok = !giveUp && checkClozeAnswer(currentCloze, val);
      const alreadyScored = judgedIndices.includes(index);
      if (!alreadyScored) {
        pushHistory();
        const wKey = getWordKey(currentWord);
        setJudgedIndices((prev) => [...prev, index]);
        setTotal((t) => t + 1);
        if (ok) {
          setScore((s) => s + 1);
          setLastErrorTags([]);
          setPassedWords((prev) => (prev.includes(wKey) ? prev : [...prev, wKey]));
          rateWord(wKey, 'know');
          setCorrectionDone(true);
        } else {
          const errTags = classifyWordError({
            word: currentWord,
            mode: 'cloze',
            userInput: val,
            phonetics,
          });
          setLastErrorTags(errTags);
          setPassedWords((prev) => prev.filter((k) => k !== wKey));
          requeueForReview(currentWord, 3);
          rateWord(wKey, 'forgot', errTags);
          setCorrectionDone(false);
          setTimeout(() => correctionInputRef.current?.focus(), 80);
        }
      } else {
        setCorrectionDone(ok);
        if (!ok) setTimeout(() => correctionInputRef.current?.focus(), 80);
      }
      setClozeResult({ ok, value: val, gaveUp: giveUp });
      if (state.settings.autoSpeak) {
        speakKorean(currentCloze.fullSentence, {
          rate: state.settings.speechRate,
          quiet: true,
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
        });
      }
    },
    [
      currentWord,
      currentCloze,
      clozeResult,
      judgedIndices,
      index,
      pushHistory,
      clozeInput,
      phonetics,
      rateWord,
      requeueForReview,
      state.settings.autoSpeak,
      state.settings.speechRate,
    ]
  );

  // Spell & Blind Dictation submit
  const handleCheckSpell = useCallback(
    (giveUp = false) => {
      if (!currentWord || spellResult !== null) return;
      const val = giveUp ? '' : spellInput;
      const ok = !giveUp && checkSpellingAnswer(currentWord.korean, val);
      const alreadyScored = judgedIndices.includes(index);
      if (!alreadyScored) {
        pushHistory();
        const wKey = getWordKey(currentWord);
        setJudgedIndices((prev) => [...prev, index]);
        setTotal((t) => t + 1);
        if (ok) {
          setScore((s) => s + 1);
          setLastErrorTags([]);
          setPassedWords((prev) => (prev.includes(wKey) ? prev : [...prev, wKey]));
          rateWord(wKey, 'know');
          setCorrectionDone(true);
        } else {
          const errTags = classifyWordError({
            word: currentWord,
            mode: mode === 'dictation' ? 'dictation' : 'spell',
            userInput: val,
            phonetics,
          });
          setLastErrorTags(errTags);
          setPassedWords((prev) => prev.filter((k) => k !== wKey));
          requeueForReview(currentWord, 3);
          rateWord(wKey, 'forgot', errTags);
          setCorrectionDone(false);
          setTimeout(() => correctionInputRef.current?.focus(), 80);
        }
      } else {
        setCorrectionDone(ok);
        if (!ok) setTimeout(() => correctionInputRef.current?.focus(), 80);
      }
      setSpellResult({ ok, value: val, gaveUp: giveUp });
      if (state.settings.autoSpeak) {
        speakKorean(currentWord.korean, {
          rate: state.settings.speechRate,
          quiet: true,
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
        });
      }
    },
    [
      currentWord,
      spellResult,
      judgedIndices,
      index,
      pushHistory,
      spellInput,
      mode,
      phonetics,
      rateWord,
      requeueForReview,
      state.settings.autoSpeak,
      state.settings.speechRate,
    ]
  );

  const handleCorrectionChange = (val: string) => {
    setCorrectionInput(val);
    if (mode === 'cloze' && currentCloze) {
      if (checkClozeAnswer(currentCloze, val)) {
        setCorrectionDone(true);
        showToast('订正正确！语境记忆已强化 ✓');
      }
    } else if (currentWord && checkSpellingAnswer(currentWord.korean, val)) {
      setCorrectionDone(true);
      showToast('订正正确！记忆已强化 ✓');
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!currentWord) return;

      if (mode === 'card') {
        if (e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault();
          if (pendingRating !== null) advanceNext();
          else setRevealed((r) => !r);
        } else if (pendingRating === null) {
          if (e.key === '1') handleCardJudge('know');
          else if (e.key === '2') handleCardJudge('fuzzy');
          else if (e.key === '3') handleCardJudge('forgot');
        }
        if (e.key.toLowerCase() === 'r') playAudio();
        if (e.key.toLowerCase() === 'z' && history.length > 0) handleGoBack();
      } else if (mode === 'quiz' && quizGate?.passed) {
        if (pickedOption === null && ['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          if (idx < quizGate.options.length) handlePickQuiz(idx);
        } else if (pickedOption !== null && (e.code === 'Space' || e.key === 'Enter')) {
          e.preventDefault();
          advanceNext();
        }
        if (e.key.toLowerCase() === 'r') playAudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentWord,
    mode,
    pendingRating,
    pickedOption,
    quizGate,
    history.length,
    advanceNext,
    handleCardJudge,
    handlePickQuiz,
    handleGoBack,
    playAudio,
  ]);

  const progressPct = useMemo(() => {
    if (sessionUniqueTotal === 0) return 100;
    if (!currentWord) return 100;
    return Math.min(100, Math.round((passedWords.length / sessionUniqueTotal) * 100));
  }, [passedWords.length, sessionUniqueTotal, currentWord]);

  const currentStreak = currentWordKey ? state.stk[currentWordKey] || 0 : 0;
  const currentNeed = currentWordKey ? state.need[currentWordKey] : undefined;
  const isCurrentHard = currentWordKey ? hardSet.has(currentWordKey) : false;

  const sessionTitle = customTitle
    ? customTitle
    : onlyHard
    ? '错题/生词本专练'
    : category === '今日'
    ? '今日抗遗忘任务'
    : category;

  const spellDiff = useMemo(() => {
    if (!currentWord || !spellResult || spellResult.ok) return null;
    return diffKoreanSpelling(currentWord.korean, spellResult.value);
  }, [currentWord, spellResult]);

  const clozeDiff = useMemo(() => {
    if (!currentCloze || !clozeResult || clozeResult.ok) return null;
    return diffKoreanSpelling(currentCloze.surfaceToken, clozeResult.value);
  }, [currentCloze, clozeResult]);

  const activeSpellHint = useMemo(() => {
    if (!currentWord || spellHintLevel === 0) return null;
    return buildSpellingHint(currentWord.korean, spellHintLevel);
  }, [currentWord, spellHintLevel]);

  /** Inline Error-Cause Tag Feedback & Quick-Edit Strip (Requirement 3) */
  const renderErrorTagFeedback = () => {
    if (!currentWordKey || !hardSet.has(currentWordKey)) return null;
    const savedTags = state.errorTags[currentWordKey] || lastErrorTags;
    return (
      <div className="rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2 text-[11px] dark:border-rose-900/50 dark:bg-rose-950/25">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-rose-700 dark:text-rose-300">错因归类（自动回流复习）：</span>
          {ERROR_TAG_LIST.map((tagId) => {
            const active = savedTags.includes(tagId);
            const meta = ERROR_TAG_META[tagId];
            return (
              <button
                key={tagId}
                type="button"
                onClick={() => toggleWordErrorTag(currentWordKey, tagId)}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                  active
                    ? meta.badgeClass + ' ring-1 ring-current'
                    : 'border-[#DCE1E8] bg-white/80 text-[#9AA3AE] hover:text-[#1F2329] dark:border-[#2C3540] dark:bg-[#14181D]'
                }`}
              >
                {active ? '✓ ' : '+'}
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  /** Reusable rich word context panel (used in Flashcard back, Quiz post-answer, Spell post-answer) */
  const renderRichDetails = (compact = false) => {
    if (!currentWord) return null;
    return (
      <div className={`space-y-2.5 ${compact ? '' : ''}`}>
        {/* Main Chinese Meaning + POS */}
        <div className="rounded-xl bg-[#F8FAF9] px-4 py-3 dark:bg-[#14191E]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-momo-600 dark:text-momo-400">
              完整释义
            </span>
            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-[#646A73] border border-[#ECEFF2] dark:bg-[#1E242D] dark:border-[#2B333E] dark:text-[#9AA3AE]">
              {POS_LABEL[currentPos]}
            </span>
          </div>
          <div className="mt-1 text-lg font-bold text-[#1F2329] dark:text-white leading-snug">
            {currentWord.meaning}
          </div>
        </div>

        {/* Sound-change Phonetics Card */}
        {phonetics?.changed && (
          <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-2.5 dark:border-sky-900/50 dark:bg-sky-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                  实际读音
                </span>
                <span className="font-kr text-sm font-bold text-[#1F2329] dark:text-white">
                  [{phonetics.pronounced}]
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {phonetics.rules.map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-900/50 dark:text-sky-200"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Authentic Korean Example Sentence with TTS */}
        {enrichment?.exKr && (
          <div className="rounded-xl border border-[#ECEFF2] bg-white px-4 py-3 dark:border-[#28303A] dark:bg-[#14181D]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-[#646A73] dark:text-[#9AA3AE]">
                <BookOpen className="h-3.5 w-3.5 text-momo-500" />
                地道例句（可朗读）
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playAudio(state.settings.speechRate, enrichment.exKr);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-momo-50 px-2.5 py-0.5 text-[11px] font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                >
                  <Volume2 className="h-3 w-3" />
                  朗读例句
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playAudio(0.65, enrichment.exKr);
                  }}
                  className="rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-medium text-[#646A73] hover:text-momo-600 dark:bg-[#222831] dark:text-[#9AA3AE]"
                >
                  慢速
                </button>
              </div>
            </div>
            <div className="font-kr text-sm font-semibold text-[#1F2329] dark:text-white leading-relaxed">
              {enrichment.exKr}
            </div>
            <div className="mt-0.5 text-xs text-[#646A73] dark:text-[#9AA3AE]">
              {enrichment.exCn}
            </div>
            {enrichment.col && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#F0F2F5] pt-2 dark:border-[#242B35]">
                <span className="text-[10px] font-semibold text-[#8F959E]">常用搭配：</span>
                {enrichment.col.split('/').map((c) => (
                  <button
                    key={c.trim()}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playAudio(state.settings.speechRate, c.trim());
                    }}
                    className="rounded-md bg-[#F4F6F8] px-2 py-0.5 font-kr text-[11px] font-medium text-[#374151] hover:bg-momo-50 hover:text-momo-700 dark:bg-[#1E242D] dark:text-[#CBD5E1]"
                  >
                    {c.trim()}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Usage / Honorific / Polysemy Note */}
        {enrichment?.note && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <span className="font-bold">用法精析：</span>
            {enrichment.note}
          </div>
        )}

        {/* Hanja Etymology */}
        {currentWord.hanja && (
          <div className="rounded-xl border border-momo-100 bg-momo-50/60 px-4 py-2.5 dark:border-momo-900/60 dark:bg-momo-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-momo-700 dark:text-momo-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>汉字词源</span>
              </div>
              <span className="text-sm font-bold text-[#1F2329] dark:text-white">
                {currentWord.hanja}
              </span>
            </div>
          </div>
        )}

        {/* Bidirectional Grammar Cross-Links */}
        {relatedGrammar.length > 0 && onOpenGrammarLesson && (
          <div className="rounded-xl border border-violet-100 bg-violet-50/60 px-4 py-2.5 dark:border-violet-900/50 dark:bg-violet-950/25">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-violet-700 dark:text-violet-300">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>关联语法讲解（点击直达）</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {relatedGrammar.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenGrammarLesson(g.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-600 hover:text-white dark:border-violet-800 dark:bg-[#1B2026] dark:text-violet-300"
                >
                  <span className="font-kr">{g.pattern}</span>
                  <span className="opacity-75">→</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Polysemous Sense Distinction Strip (1 sense = 1 card, see sibling senses at a glance) */}
        {siblingSenses.length > 1 && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/25">
            <div className="font-bold text-amber-800 dark:text-amber-300 mb-1">
              义项级拆解 · 当前复习「{currentWord.senseIndex}/{currentWord.senseTotal} {currentWord.senseLabel}」（其余义项将独立出卡）：
            </div>
            <div className="flex flex-wrap gap-1.5">
              {siblingSenses.map((s) => (
                <span
                  key={getWordKey(s)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    getWordKey(s) === currentWordKey
                      ? 'bg-amber-500 text-white'
                      : 'bg-white text-[#646A73] border border-amber-200/80 dark:bg-[#1B2026] dark:text-[#9AA3AE] dark:border-amber-900/60'
                  }`}
                >
                  {s.senseIndex}. {s.senseLabel}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* User Personal Mnemonic Note (shown on Flashcard) */}
        {!compact && (
          <div className="rounded-xl border border-[#ECEFF2] px-4 py-2.5 dark:border-[#28303A]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#8F959E]">我的助记笔记</span>
              <button
                type="button"
                onClick={() => setEditingNote((v) => !v)}
                className="flex items-center gap-1 text-[11px] font-medium text-momo-600 hover:text-momo-700 dark:text-momo-400"
              >
                <Edit3 className="h-3 w-3" />
                {editingNote ? '完成' : state.notes[currentWordKey] ? '编辑' : '添加助记'}
              </button>
            </div>

            {editingNote ? (
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setWordNote(currentWordKey, noteDraft.trim());
                      setEditingNote(false);
                      showToast('助记笔记已保存');
                    }
                  }}
                  placeholder="写下你的谐音、例句或联想记忆..."
                  className="flex-1 rounded-lg border border-[#DCE1E8] bg-white px-3 py-1.5 text-sm outline-none focus:border-momo-500 dark:border-[#303946] dark:bg-[#14181D] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    setWordNote(currentWordKey, noteDraft.trim());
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
                {state.notes[currentWordKey] || '暂无自定义笔记，点击右上角添加你的专属记忆法'}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  /** Reusable MaiMemo 3-Button / Next Action Block anchored right below the card */
  const renderCardActions = () => (
    <div className="mt-4">
      {pendingRating === null ? (
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => handleCardJudge('know')}
            className="group relative overflow-hidden rounded-xl border border-[#DCEEE7] bg-white pt-3.5 pb-3 text-center shadow-card transition hover:border-momo-400 hover:bg-momo-50/40 active:scale-[0.98] dark:border-[#243831] dark:bg-[#1B2026]"
          >
            <span className="absolute inset-x-0 top-0 h-1 bg-momo-500" />
            <div className="text-base font-bold text-momo-600 dark:text-momo-400">认识</div>
            <div className="mt-0.5 text-[11px] text-[#8F959E]">拉长间隔</div>
          </button>

          <button
            type="button"
            onClick={() => handleCardJudge('fuzzy')}
            className="group relative overflow-hidden rounded-xl border border-[#F5EBD6] bg-white pt-3.5 pb-3 text-center shadow-card transition hover:border-amber-400 hover:bg-amber-50/40 active:scale-[0.98] dark:border-[#3B3322] dark:bg-[#1B2026]"
          >
            <span className="absolute inset-x-0 top-0 h-1 bg-amber-400" />
            <div className="text-base font-bold text-amber-500">模糊</div>
            <div className="mt-0.5 text-[11px] text-[#8F959E]">稍后巩固</div>
          </button>

          <button
            type="button"
            onClick={() => handleCardJudge('forgot')}
            className="group relative overflow-hidden rounded-xl border border-[#F6DFDF] bg-white pt-3.5 pb-3 text-center shadow-card transition hover:border-rose-400 hover:bg-rose-50/40 active:scale-[0.98] dark:border-[#3D2527] dark:bg-[#1B2026]"
          >
            <span className="absolute inset-x-0 top-0 h-1 bg-rose-500" />
            <div className="text-base font-bold text-rose-500">忘记</div>
            <div className="mt-0.5 text-[11px] text-[#8F959E]">入生词本</div>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {pendingRating === 'know' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-momo-50 px-3.5 py-2 text-xs text-momo-700 dark:bg-momo-950/40 dark:text-momo-300">
              <span className="flex items-center gap-1.5 font-medium">
                <Check className="h-3.5 w-3.5 shrink-0" />
                核对释义无误？可直接进入下一个
              </span>
              <button
                type="button"
                onClick={handleRegretKnow}
                className="font-semibold text-rose-500 underline underline-offset-2 hover:text-rose-600"
              >
                记错了，加生词本
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl bg-amber-50 px-3.5 py-2 text-center text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                {pendingRating === 'fuzzy'
                  ? requeuedThisCard
                    ? '已标记「模糊」，稍后将在本轮复现巩固记忆'
                    : '已标记「模糊」，已纳入错题本安排强化复习'
                  : requeuedThisCard
                  ? '已标记「忘记」，已入错题本并将在几题后复现巩固'
                  : '已标记「忘记」，需连续认识 2 次才会移出错题本'}
              </div>
              {renderErrorTagFeedback()}
            </div>
          )}

          <button
            type="button"
            onClick={advanceNext}
            className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-momo-600 active:scale-[0.99]"
          >
            下一个
          </button>
        </div>
      )}

      <p className="mt-2 hidden sm:block text-center text-[11px] text-[#9AA3AE]">
        快捷键：1 认识 · 2 模糊 · 3 忘记 · 空格 翻卡/下一个 · R 重读 · Z 撤回
      </p>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] dark:bg-[#111418]">
      {/* Ultra-Slim Top Progress Bar */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#ECEFF2] dark:bg-[#161B20]/95 dark:border-[#242C35]">
        <div className="h-[3px] w-full bg-[#E8ECEF] dark:bg-[#232A33]">
          <div
            className="h-full bg-momo-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mx-auto flex max-w-[1000px] flex-nowrap items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={onExit}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#646A73] transition hover:bg-[#F2F4F7] hover:text-[#1F2329] dark:text-[#9AA3AE] dark:hover:bg-[#222933] dark:hover:text-white"
              aria-label="返回"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[#1F2329] dark:text-white leading-tight">
                {sessionTitle}
              </div>
              <div className="truncate whitespace-nowrap text-[11px] text-[#8F959E] tabular-nums leading-tight">
                {sessionUniqueTotal > 0 ? (
                  <>
                    <span className="sm:hidden">
                      过关 {passedWords.length}/{sessionUniqueTotal}
                      {total > 0 ? ` · 对 ${score}/${total}` : ''}
                    </span>
                    <span className="hidden sm:inline">
                      已过关 {passedWords.length} / {sessionUniqueTotal} 词
                      {deck.length > sessionUniqueTotal
                        ? ` · 队列 ${Math.min(index + 1, deck.length)}/${deck.length}`
                        : ''}
                      {total > 0 ? ` · 正确 ${score}/${total}` : ''}
                    </span>
                  </>
                ) : (
                  '0 / 0'
                )}
              </div>
            </div>
          </div>

          {/* Inline 5-Mode Switcher on Tablet Landscape & Desktop */}
          <div className="hidden md:flex items-center gap-0.5 rounded-full bg-[#F0F2F5] p-0.5 dark:bg-[#222831]">
            {(
              [
                { id: 'card', label: '闪卡', icon: Layers },
                { id: 'quiz', label: '四选一', icon: ListChecks },
                { id: 'cloze', label: '例句挖空', icon: FilePenLine },
                { id: 'dictation', label: '盲听听写', icon: Mic },
                { id: 'spell', label: '看义拼写', icon: Keyboard },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSwitchMode(id)}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  mode === id
                    ? 'bg-momo-500 text-white shadow-sm'
                    : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleGoBack}
                className="flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#646A73] transition hover:bg-[#F2F4F7] hover:text-[#1F2329] dark:text-[#9AA3AE] dark:hover:bg-[#222933]"
                title="撤回上一个 (快捷键 Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">撤回</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                isDark
                  ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                  : 'text-[#646A73] hover:bg-[#F2F4F7] hover:text-[#1F2329]'
              }`}
              title={isDark ? '切换浅色模式' : '开启黑夜模式'}
              aria-label={isDark ? '切换浅色模式' : '开启黑夜模式'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ autoSpeak: !state.settings.autoSpeak })}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                state.settings.autoSpeak
                  ? 'text-momo-600 bg-momo-50 dark:bg-momo-900/30 dark:text-momo-400'
                  : 'text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#222933]'
              }`}
              title={state.settings.autoSpeak ? '自动发音：开' : '自动发音：关'}
            >
              {state.settings.autoSpeak ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            {currentWord && (
              <button
                type="button"
                onClick={() => handleCardJudge('master')}
                className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5E9EF] px-2 sm:px-2.5 py-1 text-xs font-medium text-[#646A73] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E] dark:text-[#9AA3AE]"
                title="标记为已熟知，今后不再出现"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>熟知</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile / Portrait-Tablet 5-Mode Switcher Sub-bar */}
        <div className="mx-auto flex md:hidden max-w-[660px] items-center justify-center gap-1 overflow-x-auto no-scrollbar px-3 pb-2">
          {(
            [
              { id: 'card', label: '闪卡', icon: Layers },
              { id: 'quiz', label: '四选一', icon: ListChecks },
              { id: 'cloze', label: '挖空', icon: FilePenLine },
              { id: 'dictation', label: '听写', icon: Mic },
              { id: 'spell', label: '拼写', icon: Keyboard },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleSwitchMode(id)}
              className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                mode === id
                  ? 'bg-momo-500 text-white shadow-sm'
                  : 'bg-[#F0F2F5] text-[#646A73] hover:text-[#1F2329] dark:bg-[#222831] dark:text-[#9AA3AE]'
              }`}
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area — Wide ergonomic container for Desktop & Y700 Gen 5 Landscape */}
      <div className="mx-auto flex w-full max-w-[980px] flex-1 flex-col px-4 py-4 md:py-5 pb-safe">
        {!currentWord ? (
          <div className="mx-auto my-auto w-full max-w-[560px] animate-card rounded-2xl bg-white p-8 text-center shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-momo-50 text-momo-500 dark:bg-momo-900/40">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="text-xl font-bold text-[#1F2329] dark:text-white">
              {deck.length === 0
                ? category === '今日' && !onlyHard
                  ? '今日背词任务已全部完成'
                  : '当前分组暂无待学单词'
                : category === '今日'
                ? '这一轮任务完成了！'
                : '本轮学习圆满完成'}
            </h2>
            <p className="mt-2 text-sm text-[#646A73] dark:text-[#9AA3AE]">
              {total > 0
                ? `本轮已过关 ${passedWords.length} / ${sessionUniqueTotal} 词（共作答 ${total} 次，正确 ${score} 次）`
                : '明天系统会自动按遗忘曲线推送新一批词汇，也可以切换词书或课次继续练。'}
            </p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-momo-50 px-4 py-1.5 text-xs font-semibold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
              <span>
                今日单词进度：{todayStats.completedToday} / {todayStats.totalPlanned} 词
              </span>
              {todayStats.attemptedNotPassedToday > 0 && (
                <span className="text-amber-600 dark:text-amber-300">
                  · 另有 {todayStats.attemptedNotPassedToday} 词待巩固
                </span>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={buildDeck}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-momo-600"
              >
                <RotateCcw className="h-4 w-4" />
                再来一轮巩固
              </button>
              <button
                type="button"
                onClick={onGoVideos}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-momo-200 bg-momo-50 px-5 py-3 text-sm font-semibold text-momo-700 transition hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-900/30 dark:text-momo-300"
              >
                <Tv className="h-4 w-4" />
                看今日 4 个视频
              </button>
              <button
                type="button"
                onClick={onExit}
                className="rounded-xl border border-[#E5E9EF] px-5 py-3 text-sm font-medium text-[#646A73] transition hover:bg-[#F7F9FA] dark:border-[#2B333E] dark:text-[#9AA3AE] dark:hover:bg-[#232A34]"
              >
                返回首页
              </button>
            </div>
          </div>
        ) : (
          <div key={`${currentWordKey}-${mode}`} className="animate-card space-y-3">
            {practiceSwitched && judgedIndices.includes(index) && (
              <div className="mx-auto flex max-w-[980px] flex-wrap items-center justify-between gap-2 rounded-xl border border-momo-200/80 bg-momo-50/70 px-3.5 py-2 text-xs text-momo-800 dark:border-momo-800/60 dark:bg-momo-950/35 dark:text-momo-200">
                <span>
                  已保留当前词「<strong className="font-kr">{currentWord.korean}</strong>」用新题型免费巩固（本轮已计分，不会重复统计）
                </span>
                <button
                  type="button"
                  onClick={advanceNext}
                  className="shrink-0 rounded-lg bg-momo-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-momo-600"
                >
                  直接下一词 →
                </button>
              </div>
            )}
            {/* ==================== MODE 1: MAIMEMO FLASHCARD ==================== */}
            {mode === 'card' && (
              <div
                className={
                  revealed
                    ? 'mx-auto grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start'
                    : 'mx-auto max-w-[640px]'
                }
              >
                {/* Left Column (or Centered Card when unrevealed): Word Prompt + Tightly Attached Actions */}
                <div className={revealed ? 'lg:col-span-5 lg:sticky lg:top-20' : ''}>
                  <div
                    onClick={() => {
                      if (!revealed) setRevealed(true);
                    }}
                    className={`relative flex flex-col rounded-2xl bg-white p-5 sm:p-6 shadow-card border border-[#ECEFF2] transition dark:bg-[#1B2026] dark:border-[#28303A] ${
                      !revealed ? 'cursor-pointer min-h-[250px] sm:min-h-[280px] justify-center' : ''
                    }`}
                  >
                    {/* Top Tags + Familiarity Bars */}
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                          {currentWord.category}
                        </span>
                        {currentWord.senseTotal && currentWord.senseTotal > 1 && (
                          <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                            义项 {currentWord.senseIndex}/{currentWord.senseTotal}
                          </span>
                        )}
                        {currentWord.hanja && (
                          <span className="rounded-md bg-momo-50 px-1.5 py-0.5 text-[10px] font-semibold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                            汉字词
                          </span>
                        )}
                        {isCurrentRetry && (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                            本轮复现巩固
                          </span>
                        )}
                        {isCurrentHard && (
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
                            {currentNeed === 1 ? '错题本 · 再认1次移出' : '错题本'}
                          </span>
                        )}
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-1"
                        title={`熟悉度：已连续认识 ${currentStreak} / ${state.settings.masteryThreshold} 次`}
                      >
                        {Array.from({ length: state.settings.masteryThreshold }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1.5 w-4 rounded-full transition-colors ${
                              idx < currentStreak
                                ? 'bg-momo-500'
                                : 'bg-[#E8ECEF] dark:bg-[#2A323D]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Korean Word Centerpiece */}
                    <div className="text-center py-3">
                      <div className="font-kr text-4xl sm:text-[44px] leading-snug font-bold tracking-tight text-[#1F2329] dark:text-white break-keep">
                        {currentWord.korean}
                      </div>

                      {/* Sense-level disambiguation cue (Korean collocation only — never leaks Chinese!) */}
                      {currentWord.senseTotal && currentWord.senseTotal > 1 && (
                        <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-violet-200/80 bg-violet-50/70 px-3 py-1 text-xs text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/35 dark:text-violet-300">
                          <span className="font-semibold">语境提示</span>
                          <span className="font-kr font-bold">
                            {currentWord.senseCol
                              ? currentWord.senseCol.split('/')[0].replace(/（.*?）|\(.*?\)/g, '').trim()
                              : POS_LABEL[currentPos]}
                          </span>
                        </div>
                      )}

                      {revealed && phonetics?.changed && (
                        <div className="mt-1.5 font-kr text-sm font-semibold text-sky-600 dark:text-sky-400">
                          [{phonetics.pronounced}]
                        </div>
                      )}

                      <div className="mt-4 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playAudio();
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-[#F4F7F6] px-4 py-1.5 text-xs font-medium text-momo-700 transition hover:bg-momo-100 dark:bg-[#212A28] dark:text-momo-300"
                        >
                          {speaking ? (
                            <span className="flex items-end gap-0.5 h-3.5">
                              <span className="wave-bar w-0.5 h-2 bg-momo-500 rounded-full" />
                              <span
                                className="wave-bar w-0.5 h-3.5 bg-momo-500 rounded-full"
                                style={{ animationDelay: '0.15s' }}
                              />
                              <span
                                className="wave-bar w-0.5 h-2.5 bg-momo-500 rounded-full"
                                style={{ animationDelay: '0.3s' }}
                              />
                            </span>
                          ) : (
                            <Volume2 className="h-3.5 w-3.5 text-momo-500" />
                          )}
                          <span>韩语发音</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playAudio(0.62);
                          }}
                          className="rounded-full bg-[#F4F6F8] px-3 py-1.5 text-xs font-medium text-[#646A73] transition hover:bg-[#E8ECEF] dark:bg-[#232A34] dark:text-[#9AA3AE]"
                        >
                          慢速跟读
                        </button>
                      </div>
                    </div>

                    {!revealed && (
                      <div className="mt-6 text-center">
                        <p className="text-xs text-[#9AA3AE]">
                          在脑海回想中文释义，轻点卡片查看例句与音变，或直接点下方三键
                        </p>
                      </div>
                    )}
                  </div>

                  {/* P2 Fix: Buttons anchored DIRECTLY below the card (zero 400px empty gap!) */}
                  {renderCardActions()}
                </div>

                {/* Right Column (shown when revealed): Full Meaning, Phonetics, Example, Usage, Grammar Link, Note */}
                {revealed && (
                  <div className="lg:col-span-7 rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                    {renderRichDetails(false)}
                  </div>
                )}
              </div>
            )}

            {/* ==================== MODE 2: QUALITY-GATED FOUR-CHOICE QUIZ ==================== */}
            {mode === 'quiz' && (
              <div className="mx-auto grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-5 space-y-3">
                  <div className="rounded-2xl bg-white p-6 text-center shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                          {currentWord.category}
                        </span>
                        <span className="rounded-md bg-[#F8FAF9] px-1.5 py-0.5 text-[10px] text-[#8F959E] dark:bg-[#232A34]">
                          {POS_LABEL[currentPos]}
                        </span>
                        {currentWord.senseTotal && currentWord.senseTotal > 1 && (
                          <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                            义项 {currentWord.senseIndex}/{currentWord.senseTotal}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => playAudio()}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-momo-50 text-momo-600 hover:bg-momo-100 dark:bg-momo-900/30 dark:text-momo-400"
                        aria-label="发音"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="py-5 font-kr text-4xl font-bold text-[#1F2329] dark:text-white break-keep">
                      {currentWord.korean}
                    </div>

                    {quizGate?.promptCue && (
                      <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-violet-200/80 bg-violet-50/70 px-3 py-1 text-xs font-medium text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/35 dark:text-violet-300">
                        <span className="font-kr">{quizGate.promptCue}</span>
                      </div>
                    )}
                  </div>

                  {pickedOption !== null && (
                    <div className="hidden lg:block rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                      {renderRichDetails(true)}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 space-y-2.5">
                  {!quizGate || !quizGate.passed ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-card dark:border-amber-900/60 dark:bg-amber-950/25 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                          <Lightbulb className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                            该词更适合在语境中记忆
                          </h3>
                          <p className="text-xs leading-relaxed text-amber-800/90 dark:text-amber-300/90">
                            推荐切换「例句挖空」或「闪卡记忆」直接练出真实用法，记忆更扎实。
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSwitchMode('cloze')}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 px-3 py-2.5 text-xs font-semibold text-white hover:bg-momo-600"
                        >
                          <FilePenLine className="h-3.5 w-3.5" />
                          改用例句挖空练
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchMode('card')}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:bg-[#1B2026] dark:text-amber-200"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          改用闪卡记忆
                        </button>
                        <button
                          type="button"
                          onClick={advanceNext}
                          className="rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-semibold text-[#646A73] hover:bg-[#F7F9FA] dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-[#9AA3AE]"
                        >
                          跳过本词
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {quizGate.options.map((opt, idx) => {
                        const isCorrect = idx === quizGate.correctIndex;
                        const isPicked = pickedOption === idx;
                        let style =
                          'border-[#ECEFF2] bg-white text-[#1F2329] hover:border-momo-300 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#E8ECF2]';
                        if (pickedOption !== null) {
                          if (isCorrect) {
                            style =
                              'border-momo-500 bg-momo-50 text-momo-800 dark:border-momo-500 dark:bg-momo-950/50 dark:text-momo-200';
                          } else if (isPicked) {
                            style =
                              'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-500 dark:bg-rose-950/50 dark:text-rose-200';
                          } else {
                            style =
                              'border-[#ECEFF2] bg-white/60 text-[#9AA3AE] dark:border-[#232A33] dark:bg-[#181C21]';
                          }
                        }

                        return (
                          <button
                            key={`${idx}-${opt}`}
                            type="button"
                            onClick={() => handlePickQuiz(idx)}
                            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium shadow-card transition ${style}`}
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F2F4F7] text-xs font-bold text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]">
                              {idx + 1}
                            </span>
                            <span className="flex-1">{opt}</span>
                          </button>
                        );
                      })}

                      {pickedOption !== null && (
                        <div className="pt-2 space-y-3">
                          {pickedOption !== quizGate.correctIndex && renderErrorTagFeedback()}
                          <button
                            type="button"
                            onClick={advanceNext}
                            className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white transition hover:bg-momo-600"
                          >
                            下一题
                          </button>

                          {/* Mobile/Portrait post-answer details */}
                          <div className="lg:hidden rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                            {renderRichDetails(true)}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ==================== MODE 3: EXAMPLE-SENTENCE CLOZE (例句挖空) ==================== */}
            {mode === 'cloze' && (
              <div className="mx-auto grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                {!currentCloze ? (
                  <div className="lg:col-span-12 mx-auto max-w-[560px] rounded-2xl border border-[#ECEFF2] bg-white p-6 text-center shadow-card dark:border-[#28303A] dark:bg-[#1B2026] space-y-4">
                    <div className="text-sm font-bold text-[#1F2329] dark:text-white">
                      当前自定义词条暂未配备可挖空例句
                    </div>
                    <p className="text-xs text-[#646A73] dark:text-[#9AA3AE]">
                      可切换为「盲听听写」或「看义拼写」直接练习「{currentWord.korean}」。
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('dictation')}
                        className="rounded-xl bg-momo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-momo-600"
                      >
                        切到盲听听写
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('spell')}
                        className="rounded-xl border border-[#DCE1E8] px-4 py-2 text-xs font-semibold text-[#646A73] dark:border-[#2C3540] dark:text-[#CBD5E1]"
                      >
                        切到看义拼写
                      </button>
                      <button
                        type="button"
                        onClick={advanceNext}
                        className="rounded-xl border border-[#DCE1E8] px-4 py-2 text-xs font-semibold text-[#646A73] dark:border-[#2C3540] dark:text-[#CBD5E1]"
                      >
                        下一词
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Left: Cloze Sentence Context Card */}
                    <div className="lg:col-span-6 rounded-2xl bg-white p-5 sm:p-6 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-momo-50 px-2 py-0.5 text-[11px] font-bold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                            例句挖空 · 语境输出
                          </span>
                          <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                            {POS_LABEL[currentPos]}
                          </span>
                          {currentWord.senseTotal && currentWord.senseTotal > 1 && (
                            <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                              义项 {currentWord.senseIndex}/{currentWord.senseTotal}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => playAudio(state.settings.speechRate, currentCloze.fullSentence)}
                            className="inline-flex items-center gap-1 rounded-full bg-momo-50 px-3 py-1 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            朗读整句
                          </button>
                          <button
                            type="button"
                            onClick={() => playAudio(0.62, currentCloze.fullSentence)}
                            className="rounded-full bg-[#F2F4F7] px-2.5 py-1 text-xs font-medium text-[#646A73] hover:text-momo-600 dark:bg-[#232A34] dark:text-[#9AA3AE]"
                          >
                            慢速
                          </button>
                        </div>
                      </div>

                      {/* Korean Sentence with Blank Slot */}
                      <div className="rounded-xl bg-[#F8FAF9] border border-[#E6EFEA] px-4 py-5 dark:bg-[#14191E] dark:border-[#24322C]">
                        <p className="font-kr text-xl sm:text-2xl leading-relaxed font-semibold text-[#1F2329] dark:text-white break-keep">
                          <span>{currentCloze.before}</span>
                          <span
                            className={`mx-1 inline-flex min-w-[68px] items-center justify-center rounded-lg border-2 px-2.5 py-0.5 text-center font-bold transition ${
                              clozeResult
                                ? clozeResult.ok
                                  ? 'border-momo-500 bg-momo-50 text-momo-700 dark:bg-momo-950/50 dark:text-momo-300'
                                  : 'border-rose-400 bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300'
                                : 'border-dashed border-momo-400 bg-white text-momo-600 dark:bg-[#1B2026] dark:text-momo-300'
                            }`}
                          >
                            {clozeResult
                              ? currentCloze.surfaceToken
                              : clozeInput.trim() || '____'}
                          </span>
                          <span>{currentCloze.after}</span>
                        </p>
                      </div>

                      {/* Chinese Meaning Translation */}
                      <div className="space-y-1.5">
                        <div className="text-sm font-medium text-[#374151] dark:text-[#CBD5E1]">
                          {currentCloze.translation}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#8F959E]">
                          <span>目标义项：</span>
                          <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 font-semibold text-[#1F2329] dark:bg-[#232A34] dark:text-white">
                            {currentWord.senseLabel || currentWord.meaning}
                          </span>
                          {currentCloze.isParticleCloze && !clozeResult && (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400">
                              · 助词辨析填空
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Typed Cloze OR Confusable Korean 4-Choice */}
                    <div className="lg:col-span-6 space-y-3">
                      <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                        {/* Toggle between 手写填空 and 选词填空 */}
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#646A73] dark:text-[#9AA3AE]">
                            {clozePickMode
                              ? '从易混项中选出最贴合语境的韩语表达：'
                              : '手写填入横线处的韩语词形（原形或句中活用形均可）：'}
                          </span>
                          {(currentCloze.koreanChoices?.length ?? 0) >= 4 && !clozeResult && (
                            <div className="inline-flex rounded-lg bg-[#F0F2F5] p-0.5 dark:bg-[#14181D]">
                              <button
                                type="button"
                                onClick={() => setClozePickMode(false)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                                  !clozePickMode
                                    ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                                    : 'text-[#646A73] dark:text-[#9AA3AE]'
                                }`}
                              >
                                手写填空
                              </button>
                              <button
                                type="button"
                                onClick={() => setClozePickMode(true)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                                  clozePickMode
                                    ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                                    : 'text-[#646A73] dark:text-[#9AA3AE]'
                                }`}
                              >
                                易混选词
                              </button>
                            </div>
                          )}
                        </div>

                        {clozePickMode && (currentCloze.koreanChoices?.length ?? 0) >= 4 ? (
                          <div className="grid grid-cols-2 gap-2.5">
                            {(currentCloze.koreanChoices ?? []).map((choice, cIdx) => {
                              const isRight = checkClozeAnswer(currentCloze, choice);
                              const isPicked = clozeResult?.value === choice;
                              let cls =
                                'border-[#DCE1E8] bg-[#FAFBFD] text-[#1F2329] hover:border-momo-400 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white';
                              if (clozeResult) {
                                if (isRight) {
                                  cls =
                                    'border-momo-500 bg-momo-50 text-momo-700 dark:bg-momo-950/50 dark:text-momo-300';
                                } else if (isPicked) {
                                  cls =
                                    'border-rose-400 bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300';
                                } else {
                                  cls =
                                    'border-[#ECEFF2] bg-white/50 text-[#9AA3AE] dark:border-[#232A33] dark:bg-[#181C21]';
                                }
                              }
                              return (
                                <button
                                  key={`${cIdx}-${choice}`}
                                  type="button"
                                  disabled={clozeResult !== null}
                                  onClick={() => handleCheckCloze(choice, false)}
                                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left font-kr text-base font-bold transition ${cls}`}
                                >
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/80 text-xs text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                                    {cIdx + 1}
                                  </span>
                                  <span>{choice}</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <>
                            <input
                              ref={clozeInputRef}
                              type="text"
                              value={clozeInput}
                              disabled={clozeResult !== null}
                              onChange={(e) => setClozeInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  if (clozeResult && correctionDone) advanceNext();
                                  else if (!clozeResult) handleCheckCloze(undefined, false);
                                }
                              }}
                              placeholder="输入横线处的韩语..."
                              autoComplete="off"
                              autoCapitalize="off"
                              spellCheck={false}
                              className="w-full rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-4 py-3.5 font-kr text-xl text-[#1F2329] outline-none transition focus:border-momo-500 focus:bg-white focus:ring-2 focus:ring-momo-500/15 disabled:opacity-70 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
                            />
                            {!clozeResult && (
                              <div className="mt-3 grid grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleCheckCloze('', true)}
                                  className="rounded-xl border border-[#DCE1E8] bg-white py-3 text-sm font-semibold text-[#646A73] transition hover:bg-[#F7F9FA] dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]"
                                >
                                  不会，看答案
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCheckCloze(undefined, false)}
                                  className="rounded-xl bg-momo-500 py-3 text-sm font-semibold text-white transition hover:bg-momo-600"
                                >
                                  提交填空
                                </button>
                              </div>
                            )}
                          </>
                        )}

                        {clozeResult && clozeResult.ok && (
                          <div className="mt-4 space-y-3">
                            <div className="flex items-center gap-2 rounded-xl bg-momo-50 px-4 py-3 text-sm font-bold text-momo-700 dark:bg-momo-950/50 dark:text-momo-300">
                              <CheckCircle2 className="h-5 w-5 shrink-0" />
                              <span className="font-kr">
                                语境填空正确：{currentCloze.surfaceToken}
                                {currentCloze.surfaceToken !== currentWord.korean
                                  ? `（原形 ${currentWord.korean}）`
                                  : ''}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={advanceNext}
                              className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white transition hover:bg-momo-600"
                            >
                              下一题
                            </button>
                          </div>
                        )}

                        {clozeResult && !clozeResult.ok && (
                          <div className="mt-4 space-y-3">
                            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/30 space-y-2">
                              <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300">
                                <span>
                                  {clozeResult.gaveUp
                                    ? '参考答案（已自动记入错题本并回流）'
                                    : '逐音节核对'}
                                </span>
                                <span className="font-kr text-sm">
                                  {currentCloze.surfaceToken}
                                  {currentCloze.surfaceToken !== currentWord.korean
                                    ? ` / ${currentWord.korean}`
                                    : ''}
                                </span>
                              </div>
                              {clozeDiff && !clozeResult.gaveUp && (
                                <div className="flex flex-wrap gap-1.5">
                                  {clozeDiff.cells.map((cell, cIdx) => (
                                    <div
                                      key={cIdx}
                                      className={`flex flex-col items-center rounded-lg border px-2.5 py-1.5 font-kr ${
                                        cell.status === 'match'
                                          ? 'border-momo-300 bg-momo-50 text-momo-700 dark:border-momo-800 dark:bg-momo-950/50 dark:text-momo-300'
                                          : cell.status === 'wrong'
                                          ? 'border-rose-300 bg-white text-rose-600 dark:border-rose-800 dark:bg-[#1B2026] dark:text-rose-300'
                                          : 'border-amber-300 border-dashed bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                      }`}
                                    >
                                      <span className="text-lg font-bold leading-none">
                                        {cell.expected}
                                      </span>
                                      <span className="mt-1 text-[10px]">
                                        {cell.status === 'match'
                                          ? '✓'
                                          : cell.status === 'wrong'
                                          ? `误:${cell.actual}`
                                          : '漏写'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {renderErrorTagFeedback()}

                            {!correctionDone ? (
                              <div className="rounded-xl border border-momo-200 bg-momo-50/40 p-3.5 space-y-2.5 dark:border-momo-900/60 dark:bg-momo-950/20">
                                <div className="text-xs font-bold text-momo-800 dark:text-momo-300">
                                  请亲手打出正确词形「
                                  <span className="font-kr text-sm">
                                    {currentCloze.surfaceToken}
                                  </span>
                                  」巩固语境后过关：
                                </div>
                                <input
                                  ref={correctionInputRef}
                                  type="text"
                                  value={correctionInput}
                                  onChange={(e) => handleCorrectionChange(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && correctionDone) advanceNext();
                                  }}
                                  placeholder={`输入 ${currentCloze.surfaceToken} ...`}
                                  autoComplete="off"
                                  spellCheck={false}
                                  className="w-full rounded-xl border border-momo-300 bg-white px-3.5 py-2.5 font-kr text-lg text-[#1F2329] outline-none focus:border-momo-500 dark:border-momo-800 dark:bg-[#14181D] dark:text-white"
                                />
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    onClick={advanceNext}
                                    className="text-[11px] font-medium text-[#8F959E] underline underline-offset-2 hover:text-[#646A73]"
                                  >
                                    当前无韩语输入法？先记错题并跳过
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={advanceNext}
                                className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white transition hover:bg-momo-600"
                              >
                                订正通过 · 下一题
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {clozeResult && (
                        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                          {renderRichDetails(true)}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ==================== MODE 4 & 5: BLIND DICTATION (盲听听写) & KOREAN SPELLING (看义拼写) ==================== */}
            {(mode === 'spell' || mode === 'dictation') && (
              <div className="mx-auto grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                {/* Left: Audio-first Blind Dictation OR Meaning Prompt + Progressive Hints */}
                <div className="lg:col-span-5 rounded-2xl bg-white p-5 sm:p-6 text-center shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                        {currentWord.category}
                      </span>
                      {currentWord.senseTotal && currentWord.senseTotal > 1 && (
                        <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                          义项 {currentWord.senseIndex}/{currentWord.senseTotal}
                        </span>
                      )}
                    </div>
                    <span className="rounded-md bg-[#F8FAF9] px-2 py-0.5 text-[10px] text-[#8F959E] dark:bg-[#232A34]">
                      {POS_LABEL[currentPos]}
                    </span>
                  </div>

                  {mode === 'dictation' ? (
                    <div className="py-2 space-y-3">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-momo-50 text-momo-600 dark:bg-momo-900/40 dark:text-momo-400">
                        <Mic className="h-8 w-8" />
                      </div>
                      <div className="text-sm font-bold text-[#1F2329] dark:text-white">
                        盲听听写 · 听音写出正确韩语拼写
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => playAudio()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-momo-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-momo-600"
                        >
                          <Volume2 className="h-4 w-4" />
                          {speaking ? '正在播报...' : '重播原速'}
                        </button>
                        <button
                          type="button"
                          onClick={() => playAudio(0.62)}
                          className="rounded-full bg-[#F2F4F7] px-3.5 py-2 text-xs font-semibold text-[#646A73] hover:text-momo-600 dark:bg-[#232A34] dark:text-[#9AA3AE]"
                        >
                          慢速 0.62x
                        </button>
                        {enrichment?.exKr && (
                          <button
                            type="button"
                            onClick={() => playAudio(state.settings.speechRate, enrichment.exKr)}
                            className="rounded-full border border-momo-200 bg-momo-50/70 px-3 py-2 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-950/30 dark:text-momo-300"
                          >
                            听例句语境
                          </button>
                        )}
                      </div>

                      {/* Optional Chinese meaning peek toggle */}
                      <div>
                        <button
                          type="button"
                          onClick={() => setDictShowZh((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8F959E] hover:text-momo-600"
                        >
                          {dictShowZh ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              隐藏中文提示
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              听不清？查看中文提示
                            </>
                          )}
                        </button>
                        {(dictShowZh || spellResult !== null) && (
                          <div className="mt-2 rounded-xl bg-[#F8FAF9] px-3 py-2 text-sm font-bold text-[#1F2329] dark:bg-[#14191E] dark:text-white">
                            {currentWord.meaning}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="py-3 text-2xl font-bold text-[#1F2329] dark:text-white leading-snug">
                        {currentWord.meaning}
                      </div>

                      {currentWord.hanja && (
                        <div className="mb-3 inline-flex items-center gap-1 rounded-full bg-momo-50 px-3 py-1 text-xs font-medium text-momo-700 dark:bg-momo-900/30 dark:text-momo-300">
                          汉字词源：{currentWord.hanja}
                        </div>
                      )}
                    </>
                  )}

                  {/* Progressive Hint Controls */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    {mode === 'spell' && (
                      <>
                        <button
                          type="button"
                          onClick={() => playAudio()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-momo-50 px-3.5 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          听发音提示
                        </button>
                        <button
                          type="button"
                          onClick={() => playAudio(0.62)}
                          className="rounded-full bg-[#F2F4F7] px-3 py-1.5 text-xs font-medium text-[#646A73] hover:text-momo-600 dark:bg-[#232A34] dark:text-[#9AA3AE]"
                        >
                          慢速
                        </button>
                      </>
                    )}
                    {!spellResult && (
                      <button
                        type="button"
                        onClick={() =>
                          setSpellHintLevel((lv) => (lv < 3 ? ((lv + 1) as 1 | 2 | 3) : 3))
                        }
                        disabled={spellHintLevel >= 3}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        {spellHintLevel === 0
                          ? '提示：音节数'
                          : spellHintLevel === 1
                          ? '再提示：首音节'
                          : spellHintLevel === 2
                          ? '再提示：全声母'
                          : '已全部提示'}
                      </button>
                    )}
                  </div>

                  {activeSpellHint && !spellResult && (
                    <div className="mt-3 rounded-xl bg-amber-50/70 border border-amber-200/70 px-3.5 py-2.5 dark:bg-amber-950/25 dark:border-amber-900/50">
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        {activeSpellHint.label}
                      </div>
                      <div className="mt-1 font-kr text-xl font-bold tracking-widest text-[#1F2329] dark:text-white">
                        {activeSpellHint.text}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Input + Syllable Diff + Phonetics Trap Warning + Mandatory Correction */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                    <label className="block text-xs font-semibold text-[#646A73] dark:text-[#9AA3AE] mb-2">
                      {mode === 'dictation'
                        ? '听音拼写韩语单词（注意收音与音变）：'
                        : '输入对应的韩语单词：'}
                    </label>
                    <input
                      ref={spellInputRef}
                      type="text"
                      value={spellInput}
                      disabled={spellResult !== null}
                      onChange={(e) => setSpellInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (spellResult && correctionDone) advanceNext();
                          else if (!spellResult) handleCheckSpell(false);
                        }
                      }}
                      placeholder={
                        mode === 'dictation'
                          ? '听完发音后在此输入韩文...'
                          : '请用韩语输入法拼写...'
                      }
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      className="w-full rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-4 py-3.5 font-kr text-xl text-[#1F2329] outline-none transition focus:border-momo-500 focus:bg-white focus:ring-2 focus:ring-momo-500/15 disabled:opacity-70 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
                    />

                    {!spellResult ? (
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleCheckSpell(true)}
                          className="rounded-xl border border-[#DCE1E8] bg-white py-3 text-sm font-semibold text-[#646A73] transition hover:bg-[#F7F9FA] dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]"
                        >
                          不会，看答案
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCheckSpell(false)}
                          className="rounded-xl bg-momo-500 py-3 text-sm font-semibold text-white transition hover:bg-momo-600"
                        >
                          提交验证
                        </button>
                      </div>
                    ) : spellResult.ok ? (
                      <div className="mt-4 space-y-3">
                        <div className="flex items-center gap-2 rounded-xl bg-momo-50 px-4 py-3 text-sm font-bold text-momo-700 dark:bg-momo-950/50 dark:text-momo-300">
                          <CheckCircle2 className="h-5 w-5 shrink-0" />
                          <span className="font-kr">
                            {mode === 'dictation' ? '听写完全正确：' : '拼写完全正确：'}
                            {currentWord.korean}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={advanceNext}
                          className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white transition hover:bg-momo-600"
                        >
                          下一题
                        </button>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {/* Phonetics Trap Warning (especially valuable in Blind Dictation!) */}
                        {phonetics?.changed && (
                          <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-3.5 py-2.5 text-xs text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/35 dark:text-sky-200">
                            <span className="font-bold">音变提醒：</span>
                            该词实际读作{' '}
                            <span className="font-kr font-bold">[{phonetics.pronounced}]</span>
                            （{phonetics.rules.join(' · ')}），但正确拼写是{' '}
                            <span className="font-kr font-bold">{currentWord.korean}</span>。
                          </div>
                        )}

                        {/* Character-by-character Hangul Syllable Diff */}
                        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/30">
                          <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300 mb-2">
                            <span>
                              {spellResult.gaveUp
                                ? '正确答案（已记入错题本并自动回流）'
                                : `逐音节纠错（匹配 ${spellDiff?.matchedCount ?? 0}/${spellDiff?.totalCount ?? 0} 字）`}
                            </span>
                            <span className="font-kr text-sm">{currentWord.korean}</span>
                          </div>

                          {spellDiff && (
                            <div className="flex flex-wrap gap-1.5">
                              {spellDiff.cells.map((cell, cIdx) => (
                                <div
                                  key={cIdx}
                                  className={`flex flex-col items-center rounded-lg border px-2.5 py-1.5 font-kr ${
                                    cell.status === 'match'
                                      ? 'border-momo-300 bg-momo-50 text-momo-700 dark:border-momo-800 dark:bg-momo-950/50 dark:text-momo-300'
                                      : cell.status === 'wrong'
                                      ? 'border-rose-300 bg-white text-rose-600 dark:border-rose-800 dark:bg-[#1B2026] dark:text-rose-300'
                                      : 'border-amber-300 border-dashed bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                  }`}
                                >
                                  <span className="text-lg font-bold leading-none">
                                    {cell.expected}
                                  </span>
                                  <span className="mt-1 text-[10px]">
                                    {cell.status === 'match'
                                      ? '✓'
                                      : cell.status === 'wrong'
                                      ? `误:${cell.actual}`
                                      : '漏写'}
                                  </span>
                                </div>
                              ))}
                              {spellDiff.extraChars.map((ch, eIdx) => (
                                <div
                                  key={`extra-${eIdx}`}
                                  className="flex flex-col items-center rounded-lg border border-rose-300 bg-rose-100/70 px-2.5 py-1.5 font-kr text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                                >
                                  <span className="text-lg font-bold line-through leading-none">
                                    {ch}
                                  </span>
                                  <span className="mt-1 text-[10px]">多余</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {renderErrorTagFeedback()}

                        {/* Mandatory Correction Box */}
                        {!correctionDone ? (
                          <div className="rounded-xl border border-momo-200 bg-momo-50/40 p-3.5 space-y-2.5 dark:border-momo-900/60 dark:bg-momo-950/20">
                            <div className="text-xs font-bold text-momo-800 dark:text-momo-300">
                              请照着正确拼写重打一遍「
                              <span className="font-kr text-sm">
                                {extractPrimarySpellTarget(currentWord.korean)}
                              </span>
                              」巩固记忆后过关：
                            </div>
                            <input
                              ref={correctionInputRef}
                              type="text"
                              value={correctionInput}
                              onChange={(e) => handleCorrectionChange(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && correctionDone) advanceNext();
                              }}
                              placeholder={`输入 ${extractPrimarySpellTarget(currentWord.korean)} ...`}
                              autoComplete="off"
                              spellCheck={false}
                              className="w-full rounded-xl border border-momo-300 bg-white px-3.5 py-2.5 font-kr text-lg text-[#1F2329] outline-none focus:border-momo-500 dark:border-momo-800 dark:bg-[#14181D] dark:text-white"
                            />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={advanceNext}
                                className="text-[11px] font-medium text-[#8F959E] underline underline-offset-2 hover:text-[#646A73]"
                              >
                                当前设备无韩语键盘？先记入错题本并跳过
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2 rounded-xl bg-momo-50 px-4 py-2.5 text-xs font-bold text-momo-700 dark:bg-momo-950/40 dark:text-momo-300">
                              <Check className="h-4 w-4" />
                              订正通过！已为你加深拼写肌肉记忆
                            </div>
                            <button
                              type="button"
                              onClick={advanceNext}
                              className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white transition hover:bg-momo-600"
                            >
                              下一题
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Show rich word details after spelling/dictation submit */}
                  {spellResult && (
                    <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
                      {renderRichDetails(true)}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
