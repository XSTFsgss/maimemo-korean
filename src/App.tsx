import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  BarChart3,
  BookMarked,
  ClipboardCheck,
  Download,
  FolderOpen,
  GraduationCap,
  Headphones,
  Home,
  MessageSquareQuote,
  Monitor,
  Moon,
  Settings,
  Sun,
  Tv,
} from 'lucide-react';
import { ThemeMode, useLearningStore } from './store/useLearningStore';
import { ReviewHome, StudyMode } from './components/ReviewHome';
import { StudySession } from './components/StudySession';
import { VideosPage, VideoSubTab } from './components/VideosPage';
import { WordBankPage, WordBankTab } from './components/WordBankPage';
import { GrammarPage } from './components/GrammarPage';
import { ExamsPage } from './components/ExamsPage';
import { SentencesPage, SentencesSubTab } from './components/SentencesPage';
import { LibraryPage, LibrarySubTab } from './components/LibraryPage';
import { ListeningPage } from './components/ListeningPage';
import { StatsPage } from './components/StatsPage';
import { SettingsPage } from './components/SettingsPage';
import { DownloadModal } from './components/DownloadModal';
import { BiliVideo } from './data/videos';
import { VocabItem } from './data/vocab';
import { HOMEWORK_VIDEOS } from './data/homeworkVideos';
import { ALL_COURSE_LESSONS } from './data/courseChapters';
import { ALL_GRAMMAR_LESSONS } from './data/grammar';
import { ALL_TOPIK_EXAMS } from './data/topikExams';
import { AppRoute, NavTab, navigateToRoute, parseHashRoute } from './utils/router';
import {
  hideNativeSplash,
  registerAndroidBackHandler,
} from './utils/nativeBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SessionConfig {
  category: string;
  onlyHard: boolean;
  mode: StudyMode;
  customWords?: VocabItem[];
  customTitle?: string;
}

const VIDEO_TABS: VideoSubTab[] = ['bili', 'course78', 'daily50'];
const WORD_TABS: WordBankTab[] = ['books', 'textbook', 'hard', 'mastered', 'all'];
const LIB_TABS: LibrarySubTab[] = ['docs', 'pdfs'];
const SENTENCE_TABS: SentencesSubTab[] = ['today', 'bank'];

export function App() {
  const store = useLearningStore();
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [studyMode, setStudyMode] = useState<StudyMode>('card');
  const [pendingVideo, setPendingVideo] = useState<BiliVideo | null>(null);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null);
  const lastBackPressRef = useRef<number>(0);

  // Dismiss native Android splash screen cleanly once UI mounts
  useEffect(() => {
    hideNativeSplash();
  }, []);

  // Hash router: listen for back/forward + manual URL edits
  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((tab: NavTab, param?: string, replace = false) => {
    navigateToRoute({ tab, param }, replace);
    setRoute({ tab, param });
    if (!replace) window.scrollTo({ top: 0 });
  }, []);

  // Native Android hardware Back button handling:
  // modal -> study session -> detail view -> home -> double-tap to exit
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (downloadOpen) {
        setDownloadOpen(false);
        return true;
      }
      if (sessionConfig) {
        setSessionConfig(null);
        return true;
      }
      if (route.tab === 'grammar' && route.param) {
        go('grammar');
        return true;
      }
      if (route.tab === 'exams' && route.param) {
        go('exams');
        return true;
      }
      if (route.tab !== 'home') {
        go('home');
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        return false; // exit app cleanly
      }
      lastBackPressRef.current = now;
      store.showToast('再按一次返回键退出墨墨韩语');
      return true;
    });
  }, [downloadOpen, sessionConfig, route.tab, route.param, go, store.showToast]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      store.showToast('已开始安装离线版「墨墨韩语」到桌面！');
    }
    setDeferredPrompt(null);
  };

  const startStudy = (opts: {
    category: string;
    onlyHard?: boolean;
    mode?: StudyMode;
    customWords?: VocabItem[];
    customTitle?: string;
  }) => {
    setSessionConfig({
      category: opts.category,
      onlyHard: Boolean(opts.onlyHard),
      mode: opts.mode || studyMode,
      customWords: opts.customWords,
      customTitle: opts.customTitle,
    });
  };

  const openGrammarLesson = (lessonId: string) => {
    setSessionConfig(null);
    go('grammar', lessonId);
  };

  if (sessionConfig) {
    return (
      <>
        <StudySession
          store={store}
          category={sessionConfig.category}
          onlyHard={sessionConfig.onlyHard}
          initialMode={sessionConfig.mode}
          customWords={sessionConfig.customWords}
          customTitle={sessionConfig.customTitle}
          onExit={() => setSessionConfig(null)}
          onGoVideos={() => {
            setSessionConfig(null);
            go('videos', 'bili');
          }}
          onOpenGrammarLesson={openGrammarLesson}
        />
        {store.toastMsg && (
          <div className="fixed bottom-6 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full bg-[#1F2329] px-4 py-2 text-center text-xs font-medium text-white shadow-lg dark:bg-white dark:text-[#1F2329]">
            {store.toastMsg}
          </div>
        )}
      </>
    );
  }

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ElementType;
    badge?: string;
    bottom: boolean;
  }> = [
    {
      id: 'home',
      label: '首页',
      icon: Home,
      badge:
        store.todayStats.remainingCount > 0
          ? String(store.todayStats.remainingCount)
          : undefined,
      bottom: true,
    },
    { id: 'words', label: '选词', icon: BookMarked, bottom: true },
    {
      id: 'sentences',
      label: '短句',
      icon: MessageSquareQuote,
      badge: `${store.todayStats.sentencesDoneToday}/${store.state.settings.dailySentenceTarget}`,
      bottom: false,
    },
    {
      id: 'grammar',
      label: '语法',
      icon: GraduationCap,
      badge: `${store.state.grammarCompleted.length}/${ALL_GRAMMAR_LESSONS.length}`,
      bottom: true,
    },
    {
      id: 'exams',
      label: '模考',
      icon: ClipboardCheck,
      badge: `${Object.keys(store.state.examHistory).length}/${ALL_TOPIK_EXAMS.length}`,
      bottom: true,
    },
    { id: 'listening', label: '听力', icon: Headphones, bottom: false },
    {
      id: 'videos',
      label: '视频',
      icon: Tv,
      badge: `${store.todayStats.videosDoneToday}/${store.state.settings.dailyVideoTarget}`,
      bottom: true,
    },
    { id: 'stats', label: '统计', icon: BarChart3, bottom: true },
    { id: 'library', label: '讲义', icon: FolderOpen, bottom: false },
    { id: 'settings', label: '设置·同步', icon: Settings, bottom: false },
  ];

  const bottomItems = navItems.filter((i) => i.bottom);
  const activeTab = route.tab;

  const videoSub: VideoSubTab = VIDEO_TABS.includes(route.param as VideoSubTab)
    ? (route.param as VideoSubTab)
    : 'bili';
  const wordTab: WordBankTab = WORD_TABS.includes(route.param as WordBankTab)
    ? (route.param as WordBankTab)
    : 'books';
  const libTab: LibrarySubTab = LIB_TABS.includes(route.param as LibrarySubTab)
    ? (route.param as LibrarySubTab)
    : 'docs';
  const sentenceSub: SentencesSubTab = SENTENCE_TABS.includes(
    route.param as SentencesSubTab
  )
    ? (route.param as SentencesSubTab)
    : 'today';
  const grammarLessonId =
    route.tab === 'grammar' &&
    route.param &&
    ALL_GRAMMAR_LESSONS.some((l) => l.id === route.param)
      ? route.param
      : null;
  const examPaperId =
    route.tab === 'exams' &&
    route.param &&
    ALL_TOPIK_EXAMS.some((p) => p.id === route.param)
      ? route.param
      : null;

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#1F2329] dark:bg-[#111418] dark:text-[#E8ECF2]">
      {/* Compact top strip for phones / portrait tablets */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[#ECEFF2] bg-white/95 px-4 py-2 backdrop-blur-md md:hidden dark:border-[#222933] dark:bg-[#161B20]/95">
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-2"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-momo-500 text-sm font-bold text-white">
            한
          </span>
          <span className="text-sm font-bold text-[#1F2329] dark:text-white">
            墨墨韩语
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => go('sentences')}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
              activeTab === 'sentences'
                ? 'bg-momo-500 text-white'
                : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
            }`}
            aria-label="每日短句"
          >
            <MessageSquareQuote className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => go('listening')}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
              activeTab === 'listening'
                ? 'bg-momo-500 text-white'
                : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
            }`}
            aria-label="听力专项"
          >
            <Headphones className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => go('library')}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
              activeTab === 'library'
                ? 'bg-momo-500 text-white'
                : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
            }`}
            aria-label="讲义与教材"
          >
            <FolderOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={store.toggleDarkMode}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
              store.isDark
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : 'bg-[#F2F4F7] text-[#646A73] hover:text-[#1F2329]'
            }`}
            aria-label={store.isDark ? '切换浅色模式' : '开启黑夜模式'}
            title={store.isDark ? '切换浅色模式' : '开启黑夜模式'}
          >
            {store.isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setDownloadOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300"
            aria-label="下载中心"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => go('settings')}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
              activeTab === 'settings'
                ? 'bg-momo-500 text-white'
                : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
            }`}
            aria-label="设置与同步"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mx-auto flex min-h-screen max-w-[1320px]">
        {/* Left rail: compact (icon + short label) on md/Y700 landscape, full on xl */}
        <aside className="hidden md:flex md:w-[168px] md:shrink-0 md:flex-col md:border-r md:border-[#E8ECEF] md:bg-white/90 md:px-2.5 md:py-5 xl:w-56 xl:px-3.5 xl:py-6 sticky top-0 h-screen overflow-y-auto no-scrollbar dark:md:border-[#222933] dark:md:bg-[#151A20]">
          <div className="mb-5 flex items-center justify-between gap-1.5 px-1.5">
            <button
              type="button"
              onClick={() => go('home')}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-momo-500 text-lg font-bold text-white shadow-sm">
                한
              </span>
              <div className="min-w-0">
                <div className="text-base font-bold tracking-tight text-[#1F2329] dark:text-white truncate">
                  墨墨韩语
                </div>
                <div className="hidden xl:block text-[11px] text-[#8F959E]">
                  内置 {store.builtinVocabCount.toLocaleString()} 词
                  {store.customVocabCount > 0 ? ` · 自建 ${store.customVocabCount}` : ' · 语法 · 听力'}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={store.toggleDarkMode}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                store.isDark
                  ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                  : 'bg-[#F2F4F7] text-[#646A73] hover:bg-[#E6EAEF] hover:text-[#1F2329]'
              }`}
              aria-label={store.isDark ? '切换浅色模式' : '开启黑夜模式'}
              title={store.isDark ? '切换浅色模式' : '开启黑夜模式'}
            >
              {store.isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-1">
            {navItems.map(({ id, label, icon: Icon, badge }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => go(id)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    active
                      ? 'bg-momo-50 text-momo-600 dark:bg-momo-900/40 dark:text-momo-400'
                      : 'text-[#646A73] hover:bg-[#F5F7FA] hover:text-[#1F2329] dark:text-[#9AA3AE] dark:hover:bg-[#1E242D] dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  {badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        active
                          ? 'bg-momo-500 text-white'
                          : 'bg-[#EEF1F5] text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Quick Dark / Light / System Theme Switcher */}
          <div className="mt-3">
            {/* Compact 1-click toggle on md / Y700 landscape rail */}
            <button
              type="button"
              onClick={store.toggleDarkMode}
              className="flex xl:hidden min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5E9EF] bg-[#F7F9FA] py-2 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#E8ECF2]"
            >
              {store.isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span>浅色模式</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-500" />
                  <span>黑夜模式</span>
                </>
              )}
            </button>

            {/* Full 3-state segmented control on xl desktop */}
            <div className="hidden xl:grid grid-cols-3 gap-1 rounded-xl bg-[#F0F2F5] p-1 dark:bg-[#1B2026] border border-transparent dark:border-[#252D38]">
              {(
                [
                  { id: 'light', label: '浅色', icon: Sun },
                  { id: 'dark', label: '黑夜', icon: Moon },
                  { id: 'system', label: '自动', icon: Monitor },
                ] as { id: ThemeMode; label: string; icon: React.ElementType }[]
              ).map(({ id, label, icon: Icon }) => {
                const active = store.state.settings.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      store.updateSettings({ theme: id });
                      store.showToast(
                        id === 'dark'
                          ? '已开启黑夜模式'
                          : id === 'light'
                          ? '已切换为浅色模式'
                          : '外观已设为跟随系统'
                      );
                    }}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-white text-momo-600 shadow-sm dark:bg-[#28313D] dark:text-momo-400'
                        : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDownloadOpen(true)}
            className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-momo-200 bg-momo-50/70 py-2 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/30 dark:text-momo-300"
          >
            <Download className="h-4 w-4" />
            <span className="xl:hidden">下载</span>
            <span className="hidden xl:inline">下载中心 / 离线版</span>
          </button>

          <div className="mt-3 hidden rounded-xl bg-[#F4F8F6] p-3 text-[11px] text-[#4A6B60] xl:block dark:bg-[#192622] dark:text-[#86C7B3]">
            <div className="font-semibold">今日进度</div>
            <div className="mt-1 flex justify-between">
              <span>单词</span>
              <span className="tabular-nums font-bold">
                {store.todayStats.completedToday}/{store.todayStats.totalPlanned}
              </span>
            </div>
            <div className="mt-0.5 flex justify-between">
              <span>随机短句</span>
              <span className="tabular-nums font-bold">
                {store.todayStats.sentencesDoneToday}/{store.state.settings.dailySentenceTarget}
              </span>
            </div>
            <div className="mt-0.5 flex justify-between">
              <span>B站视频</span>
              <span className="tabular-nums font-bold">
                {store.todayStats.videosDoneToday}/{store.state.settings.dailyVideoTarget}
              </span>
            </div>
            <div className="mt-0.5 flex justify-between">
              <span>系统课</span>
              <span className="tabular-nums font-bold">
                {store.state.courseVideosCompleted.length}/{ALL_COURSE_LESSONS.length}
              </span>
            </div>
            <div className="mt-0.5 flex justify-between">
              <span>每日一句</span>
              <span className="tabular-nums font-bold">
                {store.state.hwVideosCompleted.length}/{HOMEWORK_VIDEOS.length}
              </span>
            </div>
          </div>
        </aside>

        {/* Main content: wide on desktop / Y700 landscape, comfortable on portrait */}
        <main className="min-w-0 flex-1 px-4 pt-3 pb-28 md:px-6 md:py-5 md:pb-10 xl:px-8">
          <div className="mx-auto w-full max-w-[1120px]">
            {activeTab === 'home' && (
              <ReviewHome
                store={store}
                selectedMode={studyMode}
                onSelectMode={setStudyMode}
                onStartStudy={startStudy}
                onOpenSentences={(sub) => go('sentences', sub)}
                onOpenVideos={(video) => {
                  if (video) setPendingVideo(video);
                  go('videos', 'bili');
                }}
                onOpenWordBank={(sub) => go('words', sub)}
                onOpenGrammar={() => go('grammar')}
                onOpenExams={(paperId) => go('exams', paperId)}
                onOpenListening={() => go('listening')}
                onOpenLibrary={() => go('library')}
                onOpenSettings={() => go('settings')}
                onOpenDownload={() => setDownloadOpen(true)}
              />
            )}

            {activeTab === 'sentences' && (
              <SentencesPage
                store={store}
                initialSubTab={sentenceSub}
                onSubTabChange={(t) => go('sentences', t, true)}
              />
            )}

            {activeTab === 'grammar' && (
              <GrammarPage
                store={store}
                selectedLessonId={grammarLessonId}
                onSelectLesson={(id) => go('grammar', id ?? undefined)}
                onOpenDownload={() => setDownloadOpen(true)}
              />
            )}

            {activeTab === 'exams' && (
              <ExamsPage
                store={store}
                selectedPaperId={examPaperId}
                onSelectPaper={(id) => go('exams', id ?? undefined)}
              />
            )}

            {activeTab === 'listening' && <ListeningPage store={store} />}

            {activeTab === 'videos' && (
              <VideosPage
                store={store}
                initialSubTab={videoSub}
                onSubTabChange={(t) => go('videos', t, true)}
                initialVideo={pendingVideo}
                onClearInitialVideo={() => setPendingVideo(null)}
              />
            )}

            {activeTab === 'library' && (
              <LibraryPage
                store={store}
                initialSubTab={libTab}
                onSubTabChange={(t) => go('library', t, true)}
                onOpenVideosTab={(sub) => go('videos', sub)}
                onOpenDownload={() => setDownloadOpen(true)}
              />
            )}

            {activeTab === 'words' && (
              <WordBankPage
                store={store}
                initialTab={wordTab}
                onTabChange={(t) => go('words', t, true)}
                onStartCategory={(cat, onlyHard) =>
                  startStudy({ category: cat, onlyHard: Boolean(onlyHard) })
                }
                onStartCustomWords={(words, title) =>
                  startStudy({
                    category: '全部',
                    customWords: words,
                    customTitle: title,
                  })
                }
                onOpenDownload={() => setDownloadOpen(true)}
                onOpenGrammarLesson={openGrammarLesson}
              />
            )}

            {activeTab === 'stats' && <StatsPage store={store} />}

            {activeTab === 'settings' && (
              <SettingsPage
                store={store}
                onOpenDownload={() => setDownloadOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile / portrait-tablet bottom bar: 6 destinations, ≥48px touch targets, non-crowding badge */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8ECEF] bg-white/95 backdrop-blur-md shadow-nav md:hidden pb-safe dark:border-[#242C36] dark:bg-[#161B20]/95">
        <div className="mx-auto grid max-w-[720px] grid-cols-6 px-1">
          {bottomItems.map(({ id, label, icon: Icon, badge }) => {
            const active = activeTab === id;
            const badgeNum = badge ? Number(badge) : 0;
            const compactBadge =
              badge && Number.isFinite(badgeNum) && badgeNum > 99 ? '99+' : badge;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                className={`relative flex min-h-[52px] min-w-0 flex-col items-center justify-center px-0.5 py-1.5 text-[10px] font-medium transition ${
                  active
                    ? 'text-momo-600 dark:text-momo-400'
                    : 'text-[#8F959E] hover:text-[#1F2329] dark:text-[#7E8794]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                  {id === 'home' && compactBadge && (
                    <span className="pointer-events-none absolute -top-1.5 -right-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white shadow-sm tabular-nums">
                      {compactBadge}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 max-w-full truncate whitespace-nowrap leading-tight">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <DownloadModal
        open={downloadOpen}
        onClose={() => setDownloadOpen(false)}
        store={store}
        canInstallPwa={Boolean(deferredPrompt)}
        onInstallPwa={handleInstallPwa}
      />

      {store.toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full bg-[#1F2329] px-4 py-2 text-center text-xs font-medium text-white shadow-lg dark:bg-white dark:text-[#1F2329]">
          {store.toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;
