import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Film,
  Link2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import {
  BiliVideo,
  CREATORS,
  CreatorId,
  VIDEO_LAST_VERIFIED_AT,
  getBiliEmbedUrl,
  getBiliWebUrl,
} from '../data/videos';
import { HOMEWORK_VIDEOS, HomeworkVideo } from '../data/homeworkVideos';
import {
  ALL_COURSE_LESSONS,
  COURSE_CHAPTERS,
  CourseLessonVideo,
} from '../data/courseChapters';
import { LearningStore, VideoStrategy, VideoSubtitleMode } from '../store/useLearningStore';
import { speakKorean } from '../utils/tts';
import {
  findReplacementVideo,
  parseBvidFromInput,
  patrolVideoCatalog,
} from '../utils/videoHealth';

export type VideoSubTab = 'bili' | 'course78' | 'daily50';

interface VideosPageProps {
  store: LearningStore;
  initialSubTab?: VideoSubTab;
  onSubTabChange?: (tab: VideoSubTab) => void;
  initialVideo?: BiliVideo | null;
  initialHomeworkVideo?: HomeworkVideo | null;
  initialCourseVideo?: CourseLessonVideo | null;
  onClearInitialVideo?: () => void;
  onClearInitialHomeworkVideo?: () => void;
  onClearInitialCourseVideo?: () => void;
}

export const VideosPage: React.FC<VideosPageProps> = ({
  store,
  initialSubTab = 'bili',
  onSubTabChange,
  initialVideo,
  initialHomeworkVideo,
  initialCourseVideo,
  onClearInitialVideo,
  onClearInitialHomeworkVideo,
  onClearInitialCourseVideo,
}) => {
  const {
    state,
    allBiliVideos,
    deadVideoSet,
    todayStats,
    toggleVideoWatched,
    toggleHwVideoCompleted,
    toggleCourseVideoCompleted,
    setVideoNote,
    refreshDailyVideos,
    markVideoDead,
    restoreVideoAlive,
    applyVideoAuditResults,
    addCustomBiliVideo,
    setVideoResumeSec,
    updateSettings,
    addCustomWord,
    showToast,
  } = store;

  const [sourceTab, setSourceTab] = useState<VideoSubTab>(
    initialCourseVideo
      ? 'course78'
      : initialHomeworkVideo
      ? 'daily50'
      : initialSubTab
  );

  useEffect(() => {
    if (!initialCourseVideo && !initialHomeworkVideo && !initialVideo) {
      setSourceTab(initialSubTab);
    }
  }, [initialSubTab, initialCourseVideo, initialHomeworkVideo, initialVideo]);

  const switchSourceTab = (next: VideoSubTab) => {
    setSourceTab(next);
    onSubTabChange?.(next);
  };

  // Bilibili state: default to high-res cover direct-launch to avoid Bilibili embed copyright/403 black screens!
  const [activeVideo, setActiveVideo] = useState<BiliVideo | null>(initialVideo || null);
  const [biliPreviewOnly, setBiliPreviewOnly] = useState<boolean>(true);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [iframeSlow, setIframeSlow] = useState<boolean>(false);
  const [patrolling, setPatrolling] = useState<boolean>(false);
  const [patrolProgress, setPatrolProgress] = useState<{ checked: number; total: number } | null>(
    null
  );
  const [showDeadDrawer, setShowDeadDrawer] = useState<boolean>(false);
  const [showAddBvForm, setShowAddBvForm] = useState<boolean>(false);
  const [newBvUrl, setNewBvUrl] = useState('');
  const [newBvTitle, setNewBvTitle] = useState('');
  const [newBvCreator, setNewBvCreator] = useState<CreatorId>('yishuai');
  const [newBvLevel, setNewBvLevel] = useState<'初级' | '进阶' | '中级'>('初级');

  const [creatorFilter, setCreatorFilter] = useState<'all' | CreatorId>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('全部合集');
  const [watchFilter, setWatchFilter] = useState<'all' | 'unwatched' | 'watched'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // 10-Chapter Course (78 lessons) state
  const [activeCourse, setActiveCourse] = useState<CourseLessonVideo | null>(
    initialCourseVideo || null
  );
  const [courseVideoError, setCourseVideoError] = useState(false);
  const [selectedChapter, setSelectedChapter] = useState<number>(0);
  const [courseKindFilter, setCourseKindFilter] = useState<'all' | 'vocab' | 'grammar'>('all');
  const [courseQuery, setCourseQuery] = useState('');
  const [courseResumedFrom, setCourseResumedFrom] = useState<number | null>(null);
  const courseVideoRef = useRef<HTMLVideoElement>(null);
  const lastCourseSaveRef = useRef<number>(0);

  // Daily 50 MP4 state
  const [activeHwVideo, setActiveHwVideo] = useState<HomeworkVideo | null>(
    initialHomeworkVideo || null
  );
  const [hwVideoError, setHwVideoError] = useState(false);
  const [hwSeries, setHwSeries] = useState<'all' | 'upper' | 'lower'>('all');
  const [hwWatchFilter, setHwWatchFilter] = useState<'all' | 'unwatched' | 'watched'>('all');
  const [hwQuery, setHwQuery] = useState('');
  const [hwResumedFrom, setHwResumedFrom] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastHwSaveRef = useRef<number>(0);

  // Persisted playback speed & subtitle preference shared across episodes & sessions
  const savedPlaybackRate = state.settings.videoPlaybackRate || 1.0;
  const subtitleMode: VideoSubtitleMode = state.settings.videoSubtitleMode || 'both';
  const setPersistedRate = (r: number) => {
    updateSettings({ videoPlaybackRate: r });
    if (videoRef.current) videoRef.current.playbackRate = r;
    if (courseVideoRef.current) courseVideoRef.current.playbackRate = r;
  };
  const setSubtitleMode = (m: VideoSubtitleMode) => {
    updateSettings({ videoSubtitleMode: m });
  };
  const formatTimestamp = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Quick vocab capture while watching video
  const [newKr, setNewKr] = useState('');
  const [newCn, setNewCn] = useState('');

  useEffect(() => {
    if (initialVideo) {
      switchSourceTab('bili');
      setActiveVideo(initialVideo);
      onClearInitialVideo?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVideo]);

  useEffect(() => {
    if (initialHomeworkVideo) {
      switchSourceTab('daily50');
      setActiveHwVideo(initialHomeworkVideo);
      onClearInitialHomeworkVideo?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHomeworkVideo]);

  useEffect(() => {
    if (initialCourseVideo) {
      switchSourceTab('course78');
      setActiveCourse(initialCourseVideo);
      onClearInitialCourseVideo?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCourseVideo]);

  useEffect(() => {
    setHwVideoError(false);
    setHwResumedFrom(null);
    lastHwSaveRef.current = 0;
    if (videoRef.current) videoRef.current.playbackRate = savedPlaybackRate;
  }, [savedPlaybackRate, activeHwVideo]);

  useEffect(() => {
    setCourseVideoError(false);
    setCourseResumedFrom(null);
    lastCourseSaveRef.current = 0;
    if (courseVideoRef.current) courseVideoRef.current.playbackRate = savedPlaybackRate;
  }, [savedPlaybackRate, activeCourse]);

  // Watchdog timer for embedded Bilibili iframe (flags slow/blocked loads after 6.5s)
  useEffect(() => {
    setIframeLoaded(false);
    setIframeSlow(false);
    if (!activeVideo || biliPreviewOnly) return;
    const timer = window.setTimeout(() => {
      setIframeSlow(true);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [activeVideo, biliPreviewOnly]);

  const aliveBiliVideos = useMemo(
    () => allBiliVideos.filter((v) => !deadVideoSet.has(v.bvid)),
    [allBiliVideos, deadVideoSet]
  );

  const deadBiliVideos = useMemo(
    () => allBiliVideos.filter((v) => deadVideoSet.has(v.bvid)),
    [allBiliVideos, deadVideoSet]
  );

  const dynamicCollections = useMemo(
    () => ['全部合集', ...Array.from(new Set(aliveBiliVideos.map((v) => v.collection)))],
    [aliveBiliVideos]
  );

  const completedHwSet = useMemo(
    () => new Set(state.hwVideosCompleted),
    [state.hwVideosCompleted]
  );

  const completedCourseSet = useMemo(
    () => new Set(state.courseVideosCompleted),
    [state.courseVideosCompleted]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return aliveBiliVideos.filter((v) => {
      if (creatorFilter !== 'all' && v.creator !== creatorFilter) return false;
      if (collectionFilter !== '全部合集' && v.collection !== collectionFilter) return false;
      const done = Boolean(state.videoProgress[v.bvid]?.completed);
      if (watchFilter === 'watched' && !done) return false;
      if (watchFilter === 'unwatched' && done) return false;
      if (q) {
        return (
          v.title.toLowerCase().includes(q) ||
          v.shortTitle.toLowerCase().includes(q) ||
          v.collection.toLowerCase().includes(q) ||
          v.creatorName.toLowerCase().includes(q) ||
          v.bvid.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [aliveBiliVideos, creatorFilter, collectionFilter, watchFilter, searchQuery, state.videoProgress]);

  const filteredChapters = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    return COURSE_CHAPTERS.filter(
      (ch) => selectedChapter === 0 || ch.chapterNum === selectedChapter
    )
      .map((ch) => ({
        ...ch,
        lessons: ch.lessons.filter((l) => {
          if (courseKindFilter === 'vocab' && !l.kind.includes('词汇')) return false;
          if (courseKindFilter === 'grammar' && !l.kind.includes('语法')) return false;
          if (q) {
            return (
              l.title.toLowerCase().includes(q) ||
              l.chapterTitle.toLowerCase().includes(q) ||
              l.kind.toLowerCase().includes(q)
            );
          }
          return true;
        }),
      }))
      .filter((ch) => ch.lessons.length > 0);
  }, [selectedChapter, courseKindFilter, courseQuery]);

  const filteredHwVideos = useMemo(() => {
    const q = hwQuery.trim().toLowerCase();
    return HOMEWORK_VIDEOS.filter((v) => {
      if (hwSeries !== 'all' && v.series !== hwSeries) return false;
      const done = completedHwSet.has(v.id);
      if (hwWatchFilter === 'watched' && !done) return false;
      if (hwWatchFilter === 'unwatched' && done) return false;
      if (q) {
        return (
          v.title.toLowerCase().includes(q) ||
          v.topic.toLowerCase().includes(q) ||
          v.krSentence.toLowerCase().includes(q) ||
          v.seriesTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [hwSeries, hwWatchFilter, hwQuery, completedHwSet]);

  const dailyPct =
    state.settings.dailyVideoTarget > 0
      ? Math.min(
          100,
          Math.round((todayStats.videosDoneToday / state.settings.dailyVideoTarget) * 100)
        )
      : 100;

  const hwPct =
    HOMEWORK_VIDEOS.length > 0
      ? Math.round((state.hwVideosCompleted.length / HOMEWORK_VIDEOS.length) * 100)
      : 0;

  const coursePct =
    ALL_COURSE_LESSONS.length > 0
      ? Math.round((state.courseVideosCompleted.length / ALL_COURSE_LESSONS.length) * 100)
      : 0;

  const handleNextDailyVideo = () => {
    if (!todayStats.dailyVideos.length) return;
    const curIdx = activeVideo
      ? todayStats.dailyVideos.findIndex((v) => v.bvid === activeVideo.bvid)
      : -1;
    const nextUnwatched = todayStats.dailyVideos.find(
      (v, idx) => idx > curIdx && !state.videoProgress[v.bvid]?.completed
    );
    const fallback =
      todayStats.dailyVideos[(curIdx + 1) % todayStats.dailyVideos.length];
    setActiveVideo(nextUnwatched || fallback);
  };

  const handleNextCourseVideo = () => {
    if (!ALL_COURSE_LESSONS.length) return;
    const curIdx = activeCourse
      ? ALL_COURSE_LESSONS.findIndex((v) => v.id === activeCourse.id)
      : -1;
    setActiveCourse(ALL_COURSE_LESSONS[(curIdx + 1) % ALL_COURSE_LESSONS.length]);
  };

  const handleNextHwVideo = () => {
    if (!HOMEWORK_VIDEOS.length) return;
    const curIdx = activeHwVideo
      ? HOMEWORK_VIDEOS.findIndex((v) => v.id === activeHwVideo.id)
      : -1;
    setActiveHwVideo(HOMEWORK_VIDEOS[(curIdx + 1) % HOMEWORK_VIDEOS.length]);
  };

  const handleCaptureWord = (e: React.FormEvent, tag: string) => {
    e.preventDefault();
    if (!newKr.trim() || !newCn.trim()) return;
    const ok = addCustomWord(newKr.trim(), newCn.trim(), tag);
    if (ok) {
      setNewKr('');
      setNewCn('');
    }
  };

  const handleRunPatrol = async () => {
    if (patrolling) return;
    setPatrolling(true);
    setPatrolProgress({ checked: 0, total: allBiliVideos.length });
    try {
      const res = await patrolVideoCatalog(allBiliVideos, (checked, total) => {
        setPatrolProgress({ checked, total });
      });
      applyVideoAuditResults(res.deadBvids, res.checkedAt);
      if (activeVideo && res.deadBvids.includes(activeVideo.bvid)) {
        const nextDeadSet = new Set([...deadVideoSet, ...res.deadBvids]);
        const replacement = findReplacementVideo(
          activeVideo,
          allBiliVideos,
          nextDeadSet,
          state.videoProgress
        );
        setActiveVideo(replacement);
      }
      if (res.deadBvids.length === 0) {
        showToast(
          `链接检测完成：${res.checkedCount} 个 B站稿件链接均可达（站内嵌入受B站外链限制，推荐一键直达原站/App）`
        );
      } else {
        showToast(
          `检测完成：发现 ${res.deadBvids.length} 个失效稿件，已自动下线并移出今日计划`
        );
      }
    } finally {
      setPatrolling(false);
      setPatrolProgress(null);
    }
  };

  const handleOfflineAndSwap = (video: BiliVideo) => {
    markVideoDead(video.bvid);
    const nextDead = new Set([...deadVideoSet, video.bvid]);
    const replacement = findReplacementVideo(
      video,
      allBiliVideos,
      nextDead,
      state.videoProgress
    );
    setActiveVideo(replacement);
  };

  const handleAddCustomBv = (e: React.FormEvent) => {
    e.preventDefault();
    const bvid = parseBvidFromInput(newBvUrl);
    if (!bvid) {
      showToast('请输入有效的 B站链接或 BV 号（如 BV1vWUTzSEfQ）');
      return;
    }
    if (allBiliVideos.some((v) => v.bvid === bvid)) {
      const existing = allBiliVideos.find((v) => v.bvid === bvid);
      if (existing && deadVideoSet.has(bvid)) {
        restoreVideoAlive(bvid);
      } else {
        showToast(`该视频 ${bvid} 已在课程库中`);
      }
      if (existing) setActiveVideo(existing);
      return;
    }
    const label = newBvTitle.trim() || `${CREATORS[newBvCreator].name} 最新更新 (${bvid})`;
    const created: BiliVideo = {
      bvid,
      creator: newBvCreator,
      creatorName: CREATORS[newBvCreator].name,
      collection: '博主最新更新',
      level: newBvLevel,
      title: label,
      shortTitle: label,
      duration: '05:00',
      durationSec: 300,
      views: '最新',
      publishDate: '刚刚收录',
      thumbnail: '',
      order: -1,
      isNew: true,
    };
    addCustomBiliVideo(created);
    setActiveVideo(created);
    setNewBvUrl('');
    setNewBvTitle('');
    setShowAddBvForm(false);
  };

  const totalAllVideos =
    aliveBiliVideos.length + ALL_COURSE_LESSONS.length + HOMEWORK_VIDEOS.length;
  const totalCourseHours = (
    ALL_COURSE_LESSONS.reduce((acc, l) => acc + l.durationSec, 0) / 3600
  ).toFixed(1);

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="text-lg font-bold text-[#1F2329] dark:text-white">
            沉浸式视频课程（共 {totalAllVideos} 集）
          </h1>
          <p className="text-xs text-[#8F959E]">
            B站 {aliveBiliVideos.length} 个在线 Vlog · 系统 {COURSE_CHAPTERS.length} 章 {ALL_COURSE_LESSONS.length} 课 · 每日一句 {HOMEWORK_VIDEOS.length} 课
          </p>
        </div>

        {sourceTab === 'bili' && (
          <button
            type="button"
            onClick={() => refreshDailyVideos()}
            className="flex items-center gap-1.5 rounded-full border border-[#E5E9EF] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] shadow-card transition hover:border-momo-400 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            换一批今日视频
          </button>
        )}
      </div>

      {/* 3-Tab Video Library Switcher (Single Canonical Video Hub — no duplicate in Library) */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EAECEF] p-1 dark:bg-[#171C22]">
        <button
          type="button"
          onClick={() => switchSourceTab('bili')}
          className={`flex items-center justify-center gap-1 rounded-lg py-2.5 text-xs font-semibold transition ${
            sourceTab === 'bili'
              ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
              : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
          }`}
        >
          <Tv className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">B站 4视频 ({aliveBiliVideos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => switchSourceTab('course78')}
          className={`flex items-center justify-center gap-1 rounded-lg py-2.5 text-xs font-semibold transition ${
            sourceTab === 'course78'
              ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
              : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">系统10章 ({ALL_COURSE_LESSONS.length})</span>
        </button>

        <button
          type="button"
          onClick={() => switchSourceTab('daily50')}
          className={`flex items-center justify-center gap-1 rounded-lg py-2.5 text-xs font-semibold transition ${
            sourceTab === 'daily50'
              ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
              : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
          }`}
        >
          <Film className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">每日一句 ({HOMEWORK_VIDEOS.length})</span>
        </button>
      </div>

      {/* ==================== TAB 1: 10-CHAPTER SYSTEMATIC COURSE (78 LESSONS) ==================== */}
      {sourceTab === 'course78' && (
        <div className="space-y-4">
          {activeCourse && (
            <div className="animate-card overflow-hidden rounded-2xl bg-white shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
              <div className="flex items-center justify-between border-b border-[#F0F2F5] px-4 py-2.5 dark:border-[#28303A]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="shrink-0 rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                    {activeCourse.chapterTitle}
                  </span>
                  <span className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                    {activeCourse.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCourse(null)}
                  className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#252C36]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-7 bg-black">
                  <div className="relative aspect-video w-full">
                    {courseVideoError ? (
                      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                        <AlertTriangle className="h-9 w-9 text-amber-400" />
                        <div className="text-sm font-bold">视频加载遇到波动</div>
                        <p className="text-xs text-white/75 max-w-sm">
                          可能是当前网络波动或浏览器解码限制，请重试或直接新窗口打开原视频播放。
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setCourseVideoError(false)}
                            className="rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold hover:bg-white/25"
                          >
                            重新加载
                          </button>
                          <a
                            href={activeCourse.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl bg-momo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-momo-600"
                          >
                            新窗口直接播放
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    ) : (
                      <video
                        ref={courseVideoRef}
                        key={activeCourse.url}
                        src={activeCourse.url}
                        controls
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const el = e.currentTarget;
                          el.playbackRate = savedPlaybackRate;
                          const saved = state.videoResumeSec[`course:${activeCourse.id}`] || 0;
                          if (saved > 5 && el.duration && saved < el.duration - 3) {
                            el.currentTime = saved;
                            setCourseResumedFrom(saved);
                          }
                        }}
                        onTimeUpdate={(e) => {
                          const cur = e.currentTarget.currentTime;
                          if (Math.abs(cur - lastCourseSaveRef.current) >= 3) {
                            lastCourseSaveRef.current = cur;
                            setVideoResumeSec(`course:${activeCourse.id}`, cur);
                          }
                        }}
                        onError={() => setCourseVideoError(true)}
                        onEnded={() => {
                          setVideoResumeSec(`course:${activeCourse.id}`, 0);
                          setCourseResumedFrom(null);
                          toggleCourseVideoCompleted(activeCourse.id, true);
                          showToast(`已学完「${activeCourse.chapterTitle} · ${activeCourse.title}」并自动打卡！`);
                        }}
                        className="h-full w-full"
                      />
                    )}
                  </div>
                  {/* Course Caption / Resume Info Bar */}
                  {subtitleMode !== 'off' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161B20] px-3.5 py-2 text-xs text-white/90 border-t border-white/10">
                      <span className="truncate">
                        <strong className="text-momo-400">{activeCourse.kind}</strong> · {activeCourse.chapterTitle} · {activeCourse.title}
                      </span>
                      {courseResumedFrom && (
                        <button
                          type="button"
                          onClick={() => {
                            if (courseVideoRef.current) courseVideoRef.current.currentTime = 0;
                            setVideoResumeSec(`course:${activeCourse.id}`, 0);
                            setCourseResumedFrom(null);
                          }}
                          className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-momo-300 hover:bg-white/20"
                        >
                          已从 {formatTimestamp(courseResumedFrom)} 续播 · 从头看
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-xs">
                        <span className="text-[#8F959E]">倍速(记忆)：</span>
                        {[0.75, 1.0, 1.25, 1.5, 2.0].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setPersistedRate(r)}
                            className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
                              savedPlaybackRate === r
                                ? 'bg-momo-500 text-white'
                                : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]'
                            }`}
                          >
                            {r}x
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubtitleMode(subtitleMode === 'off' ? 'both' : 'off')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          subtitleMode !== 'off'
                            ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                            : 'bg-[#F2F4F7] text-[#8F959E] dark:bg-[#252C36]'
                        }`}
                      >
                        字幕条：{subtitleMode !== 'off' ? '开' : '关'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const wasDone = completedCourseSet.has(activeCourse.id);
                          toggleCourseVideoCompleted(activeCourse.id);
                          if (!wasDone) showToast(`已打卡「${activeCourse.title}」`);
                        }}
                        className={`flex flex-1 min-w-[120px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2.5 px-3 text-xs font-semibold transition ${
                          completedCourseSet.has(activeCourse.id)
                            ? 'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800'
                            : 'bg-momo-500 text-white hover:bg-momo-600'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {completedCourseSet.has(activeCourse.id) ? '已学完 ✓' : '看完打卡 ✓'}
                      </button>

                      <button
                        type="button"
                        onClick={handleNextCourseVideo}
                        className="shrink-0 whitespace-nowrap rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                      >
                        下一节 →
                      </button>

                      <a
                        href={activeCourse.url}
                        download={activeCourse.filename}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-medium text-[#646A73] transition hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        下载
                      </a>
                    </div>
                  </div>

                  {/* Watch & Capture Word */}
                  <div className="rounded-xl bg-[#F7F9FA] p-3 dark:bg-[#14181D]">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#1F2329] dark:text-[#E8ECF2]">
                      <Sparkles className="h-3.5 w-3.5 text-momo-500" />
                      <span>课堂随手收词 & 笔记</span>
                    </div>
                    <form
                      onSubmit={(e) => handleCaptureWord(e, `系统课·${activeCourse.unit}`)}
                      className="flex flex-col gap-1.5 sm:flex-row"
                    >
                      <input
                        type="text"
                        value={newKr}
                        onChange={(e) => setNewKr(e.target.value)}
                        placeholder="韩语词或语法"
                        className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 font-kr text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                      />
                      <input
                        type="text"
                        value={newCn}
                        onChange={(e) => setNewCn(e.target.value)}
                        placeholder="中文意思"
                        className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        收词
                      </button>
                    </form>

                    <textarea
                      rows={2}
                      value={state.videoNotes[`ch-${activeCourse.id}`] || ''}
                      onChange={(e) => setVideoNote(`ch-${activeCourse.id}`, e.target.value)}
                      placeholder="记下本节课的词汇重点、语法接续或练习笔记..."
                      className="mt-2 w-full rounded-lg border border-[#E5E9EF] bg-white px-3 py-1.5 text-xs text-[#374151] outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 10-Chapter Header & Filter */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] space-y-3 dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
                  《掌握标准韩国语》{COURSE_CHAPTERS.length} 大章节系统精讲（共 {ALL_COURSE_LESSONS.length} 节 · {totalCourseHours} 小时）
                </h2>
                <p className="text-[11px] text-[#8F959E]">
                  涵盖开学、公共机关、日常生活（上/下）、交通、购物、饮食、医院、休闲、招待访问全部词汇与语法
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-momo-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                {state.courseVideosCompleted.length} / {ALL_COURSE_LESSONS.length}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
              <div
                className="h-full rounded-full bg-momo-500 transition-all duration-500"
                style={{ width: `${coursePct}%` }}
              />
            </div>

            {/* Chapter Quick Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedChapter(0)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedChapter === 0
                    ? 'bg-momo-500 text-white'
                    : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                }`}
              >
                全部 10 章
              </button>
              {COURSE_CHAPTERS.map((ch) => (
                <button
                  key={ch.chapterNum}
                  type="button"
                  onClick={() => setSelectedChapter(ch.chapterNum)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    selectedChapter === ch.chapterNum
                      ? 'bg-momo-500 text-white'
                      : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                  }`}
                >
                  第{ch.chapterNum}章 {ch.cnTitle}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA3AE]" />
                <input
                  type="text"
                  value={courseQuery}
                  onChange={(e) => setCourseQuery(e.target.value)}
                  placeholder="搜索章节或课时（如：3-4 音变 / 医院 / 购物 / 词汇）..."
                  className="w-full rounded-full border border-[#E5E9EF] bg-[#F7F9FA] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-momo-500 focus:bg-white dark:border-[#2B333E] dark:bg-[#14181D] dark:text-white"
                />
              </div>

              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'all', label: '全部课型' },
                    { id: 'vocab', label: '仅词汇课' },
                    { id: 'grammar', label: '仅语法/发音课' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setCourseKindFilter(k.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      courseKindFilter === k.id
                        ? 'bg-[#1F2329] text-white dark:bg-momo-500'
                        : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Chapter Sections */}
          <div className="space-y-3">
            {filteredChapters.map((ch) => {
              const chDone = ch.lessons.filter((l) => completedCourseSet.has(l.id)).length;
              return (
                <div
                  key={ch.chapterNum}
                  className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]"
                >
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-[#1F2329] dark:text-white">
                      {ch.title}
                    </h3>
                    <span className="rounded-full bg-[#F2F5F8] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                      {chDone} / {ch.lessons.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {ch.lessons.map((l) => {
                      const done = completedCourseSet.has(l.id);
                      const playing = activeCourse?.id === l.id;
                      const isVocab = l.kind.includes('词汇');
                      return (
                        <div
                          key={l.id}
                          onClick={() => {
                            setActiveCourse(l);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`cursor-pointer flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                            playing
                              ? 'border-momo-500 bg-momo-50/50 dark:bg-momo-900/30'
                              : done
                              ? 'border-momo-200/70 bg-momo-50/25 hover:border-momo-400 dark:border-momo-900/50 dark:bg-momo-950/20'
                              : 'border-[#F0F2F5] bg-[#FAFBFD] hover:border-momo-300 dark:border-[#252C36] dark:bg-[#14181D]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                playing
                                  ? 'bg-momo-500 text-white'
                                  : isVocab
                                  ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                                  : 'bg-violet-50 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                              }`}
                            >
                              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-bold text-[#1F2329] dark:text-white">
                                {l.title}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#8F959E] tabular-nums">
                                <span>{l.duration}</span>
                                <span>{(l.sizeBytes / 1048576).toFixed(1)} MB</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCourseVideoCompleted(l.id);
                            }}
                            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                              done
                                ? 'bg-momo-500 text-white'
                                : 'bg-[#ECEFF2] text-[#646A73] hover:bg-momo-100 hover:text-momo-700 dark:bg-[#252C36] dark:text-[#9AA3AE]'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            {done ? '已学' : '打卡'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DAILY SENTENCE 50 MP4 LESSONS (01–50 + KOREAN SENTENCE) ==================== */}
      {sourceTab === 'daily50' && (
        <div className="space-y-4">
          {activeHwVideo && (
            <div className="animate-card overflow-hidden rounded-2xl bg-white shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
              <div className="flex items-center justify-between border-b border-[#F0F2F5] px-4 py-2.5 dark:border-[#28303A]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      activeHwVideo.series === 'upper'
                        ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                        : 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                    }`}
                  >
                    {activeHwVideo.seriesTitle}
                  </span>
                  <span className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                    {activeHwVideo.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveHwVideo(null)}
                  className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#252C36]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-7 bg-black">
                  <div className="relative aspect-video w-full">
                    {hwVideoError ? (
                      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                        <AlertTriangle className="h-9 w-9 text-amber-400" />
                        <div className="text-sm font-bold">视频加载遇到波动</div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setHwVideoError(false)}
                            className="rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold hover:bg-white/25"
                          >
                            重新加载
                          </button>
                          <a
                            href={activeHwVideo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl bg-momo-500 px-4 py-2 text-xs font-semibold text-white"
                          >
                            新窗口打开 MP4
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    ) : (
                      <video
                        ref={videoRef}
                        key={activeHwVideo.url}
                        src={activeHwVideo.url}
                        controls
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const el = e.currentTarget;
                          el.playbackRate = savedPlaybackRate;
                          const saved = state.videoResumeSec[`hw:${activeHwVideo.id}`] || 0;
                          if (saved > 5 && el.duration && saved < el.duration - 3) {
                            el.currentTime = saved;
                            setHwResumedFrom(saved);
                          }
                        }}
                        onTimeUpdate={(e) => {
                          const cur = e.currentTarget.currentTime;
                          if (Math.abs(cur - lastHwSaveRef.current) >= 3) {
                            lastHwSaveRef.current = cur;
                            setVideoResumeSec(`hw:${activeHwVideo.id}`, cur);
                          }
                        }}
                        onError={() => setHwVideoError(true)}
                        onEnded={() => {
                          setVideoResumeSec(`hw:${activeHwVideo.id}`, 0);
                          setHwResumedFrom(null);
                          toggleHwVideoCompleted(activeHwVideo.id, true);
                          showToast(`已学完「${activeHwVideo.title}」并自动打卡！`);
                        }}
                        className="h-full w-full"
                      />
                    )}
                  </div>
                  {/* Live Subtitle Strip (双语 / 仅韩语 / 隐藏) + Resume indicator */}
                  {(subtitleMode !== 'off' || hwResumedFrom) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161B20] px-3.5 py-2.5 text-white border-t border-white/10">
                      {subtitleMode !== 'off' ? (
                        <div className="min-w-0">
                          <div className="font-kr text-sm font-bold text-white leading-snug">
                            {activeHwVideo.krSentence}
                          </div>
                          {subtitleMode === 'both' && (
                            <div className="text-[11px] text-white/75 mt-0.5">
                              {activeHwVideo.topic}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-white/70">字幕已隐藏（盲听模式）</span>
                      )}
                      {hwResumedFrom && (
                        <button
                          type="button"
                          onClick={() => {
                            if (videoRef.current) videoRef.current.currentTime = 0;
                            setVideoResumeSec(`hw:${activeHwVideo.id}`, 0);
                            setHwResumedFrom(null);
                          }}
                          className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-momo-300 hover:bg-white/20"
                        >
                          已从 {formatTimestamp(hwResumedFrom)} 续播 · 重看
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 p-4 space-y-3">
                  {/* Core Korean Sentence Banner with TTS (respects subtitle mode) */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-momo-50/70 border border-momo-100 px-3.5 py-2.5 dark:bg-momo-950/30 dark:border-momo-900/50">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-momo-700 dark:text-momo-300">
                        本课核心韩语原句
                      </div>
                      <div className="font-kr text-base font-bold text-[#1F2329] dark:text-white">
                        {subtitleMode === 'off' ? '（盲听隐藏中，点击下方字幕开关可显示）' : activeHwVideo.krSentence}
                      </div>
                      {subtitleMode === 'both' && (
                        <div className="text-xs text-[#646A73] dark:text-[#9AA3AE]">
                          {activeHwVideo.topic}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        speakKorean(activeHwVideo.krSentence.split('/')[0], {
                          rate: state.settings.speechRate,
                          onToast: showToast,
                        })
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-momo-500 text-white hover:bg-momo-600"
                      title="朗读本句"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-[#8F959E]">倍速(记忆)：</span>
                      {[0.75, 1.0, 1.25, 1.5, 2.0].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setPersistedRate(r)}
                          className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
                            savedPlaybackRate === r
                              ? 'bg-momo-500 text-white'
                              : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-[#F2F4F7] p-0.5 dark:bg-[#14181D]">
                      {(
                        [
                          { id: 'both', label: '双语字幕' },
                          { id: 'kr', label: '仅韩语' },
                          { id: 'off', label: '盲听' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSubtitleMode(m.id)}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                            subtitleMode === m.id
                              ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                              : 'text-[#646A73] dark:text-[#9AA3AE]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const wasDone = completedHwSet.has(activeHwVideo.id);
                        toggleHwVideoCompleted(activeHwVideo.id);
                        if (!wasDone) showToast(`已打卡完成「${activeHwVideo.title}」`);
                      }}
                      className={`flex flex-1 min-w-[120px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2.5 px-3 text-xs font-semibold transition ${
                        completedHwSet.has(activeHwVideo.id)
                          ? 'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800'
                          : 'bg-momo-500 text-white hover:bg-momo-600'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {completedHwSet.has(activeHwVideo.id) ? '已学完 ✓' : '看完打卡 ✓'}
                    </button>

                    <button
                      type="button"
                      onClick={handleNextHwVideo}
                      className="shrink-0 whitespace-nowrap rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                    >
                      下一课 →
                    </button>

                    <a
                      href={activeHwVideo.url}
                      download={activeHwVideo.filename}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-medium text-[#646A73] hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      下载
                    </a>
                  </div>

                  <div className="rounded-xl bg-[#F7F9FA] p-3 dark:bg-[#14181D]">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#1F2329] dark:text-[#E8ECF2]">
                      <Sparkles className="h-3.5 w-3.5 text-momo-500" />
                      <span>跟读笔记与收词</span>
                    </div>
                    <form
                      onSubmit={(e) => handleCaptureWord(e, `每日一句·第${activeHwVideo.episode}课`)}
                      className="flex flex-col gap-1.5 sm:flex-row"
                    >
                      <input
                        type="text"
                        value={newKr}
                        onChange={(e) => setNewKr(e.target.value)}
                        placeholder="韩语表达"
                        className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 font-kr text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                      />
                      <input
                        type="text"
                        value={newCn}
                        onChange={(e) => setNewCn(e.target.value)}
                        placeholder="中文意思"
                        className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        收词
                      </button>
                    </form>

                    <textarea
                      rows={2}
                      value={state.videoNotes[`hw-${activeHwVideo.id}`] || ''}
                      onChange={(e) => setVideoNote(`hw-${activeHwVideo.id}`, e.target.value)}
                      placeholder="记录本课的发音要点或造句练习..."
                      className="mt-2 w-full rounded-lg border border-[#E5E9EF] bg-white px-3 py-1.5 text-xs text-[#374151] outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] space-y-3 dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
                  每日一句韩语 · 全 01–50 课（含韩语原句与跟读发音）
                </h2>
                <p className="text-[11px] text-[#8F959E]">
                  连续编号 01–50 课 · 卡片附带韩语原句，点击喇叭即可先听后看
                </p>
              </div>
              <span className="rounded-full bg-momo-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                {state.hwVideosCompleted.length} / {HOMEWORK_VIDEOS.length}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
              <div
                className="h-full rounded-full bg-momo-500 transition-all duration-500"
                style={{ width: `${hwPct}%` }}
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'all', label: `全部 01–50 课` },
                    { id: 'upper', label: `上集（01–25）` },
                    { id: 'lower', label: `下集（26–50）` },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setHwSeries(s.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      hwSeries === s.id
                        ? 'bg-momo-500 text-white'
                        : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-48">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA3AE]" />
                  <input
                    type="text"
                    value={hwQuery}
                    onChange={(e) => setHwQuery(e.target.value)}
                    placeholder="搜索韩语原句或中文..."
                    className="w-full rounded-full border border-[#E5E9EF] bg-[#F7F9FA] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-momo-500 focus:bg-white dark:border-[#2B333E] dark:bg-[#14181D] dark:text-white"
                  />
                </div>
                <select
                  value={hwWatchFilter}
                  onChange={(e) =>
                    setHwWatchFilter(e.target.value as 'all' | 'unwatched' | 'watched')
                  }
                  className="rounded-full border border-[#E5E9EF] bg-[#F7F9FA] px-2.5 py-1.5 text-xs text-[#374151] outline-none dark:border-[#2B333E] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                >
                  <option value="all">全部状态</option>
                  <option value="unwatched">仅看未学</option>
                  <option value="watched">仅看已学</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {filteredHwVideos.map((v) => {
                const done = completedHwSet.has(v.id);
                const playing = activeHwVideo?.id === v.id;
                return (
                  <div
                    key={v.id}
                    onClick={() => {
                      setActiveHwVideo(v);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`cursor-pointer flex flex-col justify-between gap-2 rounded-xl border p-3 transition ${
                      playing
                        ? 'border-momo-500 bg-momo-50/50 dark:bg-momo-900/30'
                        : done
                        ? 'border-momo-200/70 bg-momo-50/25 hover:border-momo-400 dark:border-momo-900/50 dark:bg-momo-950/20'
                        : 'border-[#F0F2F5] bg-[#FAFBFD] hover:border-momo-300 dark:border-[#252C36] dark:bg-[#14181D]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                              v.series === 'upper'
                                ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                                : 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                            }`}
                          >
                            {String(v.episode).padStart(2, '0')}
                          </span>
                          <span className="truncate text-xs font-bold text-[#1F2329] dark:text-white">
                            {v.topic}
                          </span>
                        </div>
                        <div className="mt-1.5 font-kr text-xs font-semibold text-momo-700 dark:text-momo-300 line-clamp-1">
                          {v.krSentence}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakKorean(v.krSentence.split('/')[0], {
                            rate: state.settings.speechRate,
                            onToast: showToast,
                          });
                        }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white border border-[#E5E9EF] text-momo-600 hover:bg-momo-500 hover:text-white dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-momo-400"
                        title="试听韩语原句"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#ECEFF2]/80 dark:border-[#242C36]">
                      <div className="flex items-center gap-2 text-[10px] text-[#8F959E] tabular-nums">
                        <span>{v.series === 'upper' ? '上集' : '下集'}</span>
                        <span>{v.duration}</span>
                        <span>{(v.sizeBytes / 1048576).toFixed(1)} MB</span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleHwVideoCompleted(v.id);
                        }}
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                          done
                            ? 'bg-momo-500 text-white'
                            : 'bg-[#ECEFF2] text-[#646A73] hover:bg-momo-100 hover:text-momo-700 dark:bg-[#252C36] dark:text-[#9AA3AE]'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        {done ? '已学' : '打卡'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: BILIBILI DAILY 4 VIDEOS (WITH LIVENESS PATROL & AUTO-SWAP) ==================== */}
      {sourceTab === 'bili' && (
        <>
          {/* Requirement 5: Video Liveness Patrol & Creator Latest Update Toolbar */}
          <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#1F2329] dark:text-white">
                    <span>B站稿件链接检测</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      链接有效 {aliveBiliVideos.length} 集
                    </span>
                    {deadBiliVideos.length > 0 && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                        已下线 {deadBiliVideos.length}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8F959E]">
                    仅检测稿件链接与封面可达性；B站外链嵌入受版权限制，默认采用封面直达原站/App 播放（最近检测：{state.lastVideoAuditAt || VIDEO_LAST_VERIFIED_AT}）
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={patrolling}
                  onClick={handleRunPatrol}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-momo-600 disabled:opacity-60"
                >
                  <Activity className={`h-3.5 w-3.5 ${patrolling ? 'animate-spin' : ''}`} />
                  {patrolling && patrolProgress
                    ? `巡检中 ${patrolProgress.checked}/${patrolProgress.total}`
                    : '一键全库巡检'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowAddBvForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1E8] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  收录新 BV
                </button>

                {deadBiliVideos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDeadDrawer((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    已下线 ({deadBiliVideos.length})
                  </button>
                )}
              </div>
            </div>

            {patrolling && patrolProgress && (
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
                  <div
                    className="h-full rounded-full bg-momo-500 transition-all duration-200"
                    style={{
                      width: `${Math.round(
                        (patrolProgress.checked / Math.max(1, patrolProgress.total)) * 100
                      )}%`,
                    }}
                  />
                </div>
                <div className="text-[11px] text-[#8F959E]">
                  正在逐条核验 BV 封面与资源存活状态，失效视频将自动下线并避开每日推荐...
                </div>
              </div>
            )}

            {/* Quick Custom BV Form */}
            {showAddBvForm && (
              <form
                onSubmit={handleAddCustomBv}
                className="rounded-xl border border-momo-200 bg-momo-50/40 p-3 space-y-2 dark:border-momo-900/50 dark:bg-momo-950/20"
              >
                <div className="text-xs font-bold text-momo-800 dark:text-momo-300">
                  博主又发新视频了？粘贴 B站链接或 BV 号立即收录到课程库：
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newBvUrl}
                    onChange={(e) => setNewBvUrl(e.target.value)}
                    placeholder="粘贴 B站链接或 BV 号（如 BV1vWUTzSEfQ）"
                    className="sm:col-span-5 rounded-lg border border-[#DCE1E8] bg-white px-3 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#14181D] dark:text-white"
                  />
                  <input
                    type="text"
                    value={newBvTitle}
                    onChange={(e) => setNewBvTitle(e.target.value)}
                    placeholder="视频标题（可选）"
                    className="sm:col-span-4 rounded-lg border border-[#DCE1E8] bg-white px-3 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#14181D] dark:text-white"
                  />
                  <select
                    value={newBvCreator}
                    onChange={(e) => setNewBvCreator(e.target.value as CreatorId)}
                    className="sm:col-span-2 rounded-lg border border-[#DCE1E8] bg-white px-2 py-1.5 text-xs outline-none dark:border-[#2B333E] dark:bg-[#14181D] dark:text-white"
                  >
                    <option value="yishuai">韩国人艺率</option>
                    <option value="xiaoyu">小鱼03Y0</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-1 rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-momo-600"
                  >
                    收录
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#646A73] dark:text-[#9AA3AE]">
                  <span>难度标签：</span>
                  {(['初级', '进阶', '中级'] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setNewBvLevel(lv)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        newBvLevel === lv
                          ? 'bg-momo-500 text-white'
                          : 'bg-white text-[#646A73] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
                      }`}
                    >
                      {lv}
                    </button>
                  ))}
                </div>
              </form>
            )}

            {/* Offlined Dead BVs Drawer */}
            {showDeadDrawer && deadBiliVideos.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2 dark:border-rose-900/50 dark:bg-rose-950/20">
                <div className="text-xs font-bold text-rose-700 dark:text-rose-300">
                  已自动下线的失效 / 黑屏视频（不再出现在今日推荐与目录中）：
                </div>
                <div className="space-y-1.5">
                  {deadBiliVideos.map((v) => (
                    <div
                      key={v.bvid}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs dark:bg-[#1B2026]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#1F2329] dark:text-white">
                          {v.shortTitle}
                        </div>
                        <div className="text-[10px] text-[#8F959E]">
                          {v.creatorName} · {v.bvid}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => restoreVideoAlive(v.bvid)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-momo-200 bg-momo-50 px-2.5 py-1 text-[11px] font-semibold text-momo-700 hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-950/30 dark:text-momo-300"
                      >
                        <RotateCcw className="h-3 w-3" />
                        恢复上线
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {activeVideo && (
            <div className="animate-card overflow-hidden rounded-2xl bg-white shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
              <div className="flex items-center justify-between border-b border-[#F0F2F5] px-4 py-2.5 dark:border-[#28303A]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      activeVideo.creator === 'yishuai'
                        ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                        : 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                    }`}
                  >
                    {activeVideo.creatorName}
                  </span>
                  {activeVideo.isNew && (
                    <span className="shrink-0 rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      NEW
                    </span>
                  )}
                  <span className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                    {activeVideo.shortTitle}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setBiliPreviewOnly((v) => !v)}
                    className="rounded-lg border border-[#E5E9EF] px-2.5 py-1 text-[11px] font-medium text-[#646A73] hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E] dark:text-[#9AA3AE]"
                  >
                    {biliPreviewOnly ? '尝试站内嵌入播' : '切为封面直达模式'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#252C36]"
                    aria-label="关闭播放器"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Player / High-Res Fallback Cover */}
                <div className="lg:col-span-7 flex flex-col">
                  <div className="relative aspect-video w-full bg-[#111418]">
                    {biliPreviewOnly ? (
                      <div className="relative h-full w-full overflow-hidden">
                        {activeVideo.thumbnail && (
                          <img
                            src={activeVideo.thumbnail}
                            alt={activeVideo.shortTitle}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover opacity-55"
                          />
                        )}
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45 p-5 text-center text-white">
                          <div className="text-sm font-bold max-w-md line-clamp-2">
                            {activeVideo.shortTitle}
                          </div>
                          <a
                            href={getBiliWebUrl(activeVideo.bvid)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-full bg-[#FB7299] px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-[#e85d87]"
                          >
                            <Play className="h-4 w-4 fill-current" />
                            前往 B站原站 / App 高清播放
                            <ExternalLink className="h-4 w-4" />
                          </a>
                          <span className="text-[11px] text-white/80">
                            支持高清画质、双语字幕与倍速，看完切回点「看完打卡 ✓」
                          </span>
                        </div>
                      </div>
                    ) : (
                      <iframe
                        key={activeVideo.bvid}
                        src={getBiliEmbedUrl(activeVideo.bvid, false)}
                        title={activeVideo.title}
                        referrerPolicy="no-referrer"
                        onLoad={() => {
                          setIframeLoaded(true);
                          setIframeSlow(false);
                        }}
                        className="h-full w-full border-0"
                        allowFullScreen
                        allow="autoplay; fullscreen; picture-in-picture"
                      />
                    )}
                  </div>

                  {/* Honest Bilibili Playback & Instant Offline/Auto-Swap Fallback Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/90 border-y border-amber-200/80 px-4 py-2.5 dark:bg-amber-950/35 dark:border-amber-900/50">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5 dark:text-amber-400" />
                      <div className="text-xs leading-snug text-amber-900 dark:text-amber-200">
                        <strong>
                          {biliPreviewOnly
                            ? '推荐使用封面直达 B站原站 / App 观看（避免外链版权/防盗链黑屏）'
                            : iframeSlow && !iframeLoaded
                            ? '站内嵌入响应较慢或被B站版权限制拦截：'
                            : '站内嵌入提示失效或版权限制？'}
                        </strong>{' '}
                        如确认原站也无法观看，可一键标记不可播并从今日计划移除。
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href={getBiliWebUrl(activeVideo.bvid)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-[#FB7299] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#e85d87]"
                      >
                        去 B站原站
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleOfflineAndSwap(activeVideo)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-600 transition hover:bg-rose-50 dark:border-rose-800 dark:bg-[#1B2026] dark:text-rose-300"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        不可播·移出计划
                      </button>
                      <button
                        type="button"
                        onClick={() => switchSourceTab('course78')}
                        className="rounded-xl border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100/60 dark:border-amber-800 dark:bg-[#1B2026] dark:text-amber-200"
                      >
                        看站内系统课
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right side controls & notes */}
                <div className="lg:col-span-5 p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="text-xs leading-relaxed text-[#646A73] dark:text-[#9AA3AE]">
                      {activeVideo.title}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const wasDone = Boolean(state.videoProgress[activeVideo.bvid]?.completed);
                          toggleVideoWatched(activeVideo.bvid);
                          if (!wasDone) showToast('视频打卡成功！距离今日 4 视频目标更近一步');
                        }}
                        className={`flex flex-1 min-w-[130px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2.5 px-4 text-xs font-semibold transition ${
                          state.videoProgress[activeVideo.bvid]?.completed
                            ? 'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800'
                            : 'bg-momo-500 text-white hover:bg-momo-600'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {state.videoProgress[activeVideo.bvid]?.completed
                          ? '已打卡 ✓（取消）'
                          : '看完打卡 ✓'}
                      </button>

                      <button
                        type="button"
                        onClick={handleNextDailyVideo}
                        className="shrink-0 whitespace-nowrap rounded-xl border border-[#DCE1E8] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                      >
                        下一个今日视频 →
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F7F9FA] p-3 dark:bg-[#14181D]">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#1F2329] dark:text-[#E8ECF2]">
                      <Sparkles className="h-3.5 w-3.5 text-momo-500" />
                      <span>边看边收词（一键加入墨墨生词本）</span>
                    </div>
                    <form
                      onSubmit={(e) => handleCaptureWord(e, `视频·${activeVideo.creatorName}`)}
                      className="flex flex-col gap-1.5 sm:flex-row"
                    >
                      <input
                        type="text"
                        value={newKr}
                        onChange={(e) => setNewKr(e.target.value)}
                        placeholder="韩语词/短句"
                        className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 font-kr text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                      />
                      <input
                        type="text"
                        value={newCn}
                        onChange={(e) => setNewCn(e.target.value)}
                        placeholder="中文意思"
                        className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        收词
                      </button>
                    </form>

                    <textarea
                      rows={2}
                      value={state.videoNotes[activeVideo.bvid] || ''}
                      onChange={(e) => setVideoNote(activeVideo.bvid, e.target.value)}
                      placeholder="记录本条视频的跟读笔记、连音要点或地道表达..."
                      className="mt-2 w-full rounded-lg border border-[#E5E9EF] bg-white px-3 py-1.5 text-xs text-[#374151] outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Daily 4-Video Task Plan Card */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Tv className="h-4 w-4 text-momo-500" />
                <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
                  今日必看计划（每天 {state.settings.dailyVideoTarget} 个）
                </h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  todayStats.videosDoneToday >= state.settings.dailyVideoTarget
                    ? 'bg-momo-500 text-white'
                    : 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                }`}
              >
                {todayStats.videosDoneToday >= state.settings.dailyVideoTarget
                  ? `今日已达标 ${todayStats.videosDoneToday}/${state.settings.dailyVideoTarget} ✓`
                  : `已完成 ${todayStats.videosDoneToday} / ${state.settings.dailyVideoTarget}`}
              </span>
            </div>

            <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
              <div
                className="h-full rounded-full bg-momo-500 transition-all duration-500"
                style={{ width: `${dailyPct}%` }}
              />
            </div>

            <div className="mb-3.5 flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'balanced', label: '2 艺率 + 2 小鱼' },
                  { id: 'yishuai', label: '专看韩国人艺率' },
                  { id: 'xiaoyu', label: '专看小鱼03Y0' },
                  { id: 'shortest', label: '短时长优先' },
                ] as { id: VideoStrategy; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => refreshDailyVideos(s.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                    state.settings.videoStrategy === s.id
                      ? 'bg-momo-500 text-white'
                      : 'bg-[#F2F4F7] text-[#646A73] hover:text-[#1F2329] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {todayStats.dailyVideos.map((video, idx) => {
                const done = Boolean(state.videoProgress[video.bvid]?.completed);
                const isPlaying = activeVideo?.bvid === video.bvid;
                return (
                  <div
                    key={video.bvid}
                    onClick={() => setActiveVideo(video)}
                    className={`group cursor-pointer overflow-hidden flex flex-col rounded-xl border transition ${
                      isPlaying
                        ? 'border-momo-500 bg-momo-50/40 dark:bg-momo-900/30'
                        : 'border-[#ECEFF2] bg-[#FAFBFD] hover:border-momo-300 dark:border-[#28303A] dark:bg-[#14181D]'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      <img
                        src={video.thumbnail}
                        alt={video.shortTitle}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                      <span className="absolute top-2 left-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        今日 0{idx + 1}
                      </span>
                      {video.isNew && (
                        <span className="absolute top-2 right-2 rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                          最新更新
                        </span>
                      )}
                      <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                        {video.duration}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                      <div className="line-clamp-2 text-xs font-semibold text-[#1F2329] dark:text-[#E8ECF2] leading-snug">
                        {video.shortTitle}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            video.creator === 'yishuai'
                              ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                              : 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                          }`}
                        >
                          {video.creatorName}
                        </span>

                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <a
                            href={getBiliWebUrl(video.bvid)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full bg-[#FFF0F4] px-2 py-0.5 text-[10px] font-semibold text-[#FB7299] hover:bg-[#FB7299] hover:text-white dark:bg-[#3A1B26]"
                            title="直接去 B站打开"
                          >
                            B站↗
                          </a>
                          <button
                            type="button"
                            onClick={() => toggleVideoWatched(video.bvid)}
                            className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                              done
                                ? 'bg-momo-500 text-white'
                                : 'bg-[#ECEFF2] text-[#646A73] hover:bg-momo-100 hover:text-momo-700 dark:bg-[#252C36] dark:text-[#9AA3AE]'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            {done ? '已看' : '打卡'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Creator Filter Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(['yishuai', 'xiaoyu'] as CreatorId[]).map((cid) => {
              const info = CREATORS[cid];
              const videos = aliveBiliVideos.filter((v) => v.creator === cid);
              const watched = videos.filter((v) => state.videoProgress[v.bvid]?.completed).length;
              const active = creatorFilter === cid;
              return (
                <div
                  key={cid}
                  onClick={() => setCreatorFilter(active ? 'all' : cid)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                    active
                      ? 'border-momo-500 bg-momo-50/40 dark:bg-momo-950/30'
                      : 'border-[#ECEFF2] bg-white hover:border-momo-300 dark:border-[#28303A] dark:bg-[#1B2026]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white ${
                          cid === 'yishuai' ? 'bg-momo-500' : 'bg-sky-500'
                        }`}
                      >
                        {info.name.slice(0, 1)}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#1F2329] dark:text-white">
                            {info.name}
                          </span>
                          <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[10px] text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]">
                            {info.badge}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8F959E]">
                          共 {videos.length} 个视频 · 已看 {watched} 个
                        </div>
                      </div>
                    </div>
                    <a
                      href={info.spaceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] hover:text-momo-600 dark:hover:bg-[#252C36]"
                      title="访问 B站个人空间"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                  <p className="mt-2 text-xs text-[#646A73] dark:text-[#9AA3AE] line-clamp-1">
                    {info.bio}
                  </p>
                </div>
              );
            })}
          </div>

          {/* All Bilibili Catalog */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between mb-3">
              <h3 className="text-sm font-bold text-[#1F2329] dark:text-white">
                B站全部视频课程库 ({filteredCatalog.length})
              </h3>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA3AE]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索标题、场景、合集..."
                    className="w-full rounded-full border border-[#E5E9EF] bg-[#F7F9FA] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-momo-500 focus:bg-white dark:border-[#2B333E] dark:bg-[#14181D] dark:text-white"
                  />
                </div>

                <select
                  value={watchFilter}
                  onChange={(e) => setWatchFilter(e.target.value as 'all' | 'unwatched' | 'watched')}
                  className="rounded-full border border-[#E5E9EF] bg-[#F7F9FA] px-2.5 py-1.5 text-xs text-[#374151] outline-none dark:border-[#2B333E] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                >
                  <option value="all">全部状态</option>
                  <option value="unwatched">仅看未学</option>
                  <option value="watched">仅看已学</option>
                </select>
              </div>
            </div>

            <div className="mb-3.5 flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {dynamicCollections.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setCollectionFilter(col)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                    collectionFilter === col
                      ? 'bg-[#1F2329] text-white dark:bg-momo-500'
                      : 'bg-[#F2F4F7] text-[#646A73] hover:text-[#1F2329] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                  }`}
                >
                  {col}
                </button>
              ))}
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8F959E]">
                没有匹配的视频，试试切换筛选条件
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {filteredCatalog.map((v) => {
                  const done = Boolean(state.videoProgress[v.bvid]?.completed);
                  const playing = activeVideo?.bvid === v.bvid;
                  return (
                    <div
                      key={v.bvid}
                      onClick={() => {
                        setActiveVideo(v);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`cursor-pointer flex gap-2.5 rounded-xl border p-2 transition ${
                        playing
                          ? 'border-momo-500 bg-momo-50/40 dark:bg-momo-950/30'
                          : 'border-[#F0F2F5] hover:border-momo-300 dark:border-[#252C36]'
                      }`}
                    >
                      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                        {v.thumbnail ? (
                          <img
                            src={v.thumbnail}
                            alt={v.shortTitle}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-momo-50 text-momo-600 dark:bg-momo-950/40 dark:text-momo-300">
                            <Tv className="h-5 w-5" />
                          </div>
                        )}
                        <span className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded bg-black/70 px-1 py-0.5 text-[10px] text-white tabular-nums">
                          <Clock className="h-2.5 w-2.5" />
                          {v.duration}
                        </span>
                        {v.isNew && (
                          <span className="absolute top-1 right-1 rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            NEW
                          </span>
                        )}
                        {done && (
                          <span className="absolute top-1 left-1 rounded bg-momo-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            已看
                          </span>
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div className="line-clamp-2 text-xs font-medium text-[#1F2329] dark:text-[#E8ECF2] leading-snug">
                          {v.shortTitle}
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#8F959E]">
                          <span
                            className={
                              v.creator === 'yishuai'
                                ? 'text-momo-600 dark:text-momo-400 font-medium'
                                : 'text-sky-600 dark:text-sky-400 font-medium'
                            }
                          >
                            {v.creatorName}
                          </span>
                          <span>
                            {v.views} 播放 · {v.publishDate}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
