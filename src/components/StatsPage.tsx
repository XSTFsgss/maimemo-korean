import React, { useState, useMemo } from 'react';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Flame,
  Info,
  TrendingUp,
  Tv,
} from 'lucide-react';
import { ALL_GRAMMAR_LESSONS } from '../data/grammar';
import { ALL_TOPIK_EXAMS } from '../data/topikExams';
import { ALL_COURSE_LESSONS, COURSE_CHAPTERS } from '../data/courseChapters';
import { HOMEWORK_VIDEOS } from '../data/homeworkVideos';
import {
  LearningStore,
  getDateOffsetKey,
  getTodayKey,
} from '../store/useLearningStore';

interface StatsPageProps {
  store: LearningStore;
}

const CURVE_LABELS = ['5分', '30分', '12时', '1天', '2天', '4天', '7天', '15天', '30天'];
const EBBINGHAUS_BASE = [100, 58, 44, 34, 28, 25, 23, 21, 19];
const MIN_RETENTION_SAMPLES = 20;

function formatPct(val: number, total: number): string {
  if (total <= 0 || val <= 0) return '0.0%';
  const raw = (val / total) * 100;
  if (raw < 0.1) return '<0.1%';
  if (val < total && raw >= 99.95) return '99.9%';
  return `${raw.toFixed(1)}%`;
}

function pctBarWidth(val: number, total: number): number {
  if (total <= 0 || val <= 0) return 0;
  return Math.max(1.5, Math.min(100, (val / total) * 100));
}

export const StatsPage: React.FC<StatsPageProps> = ({ store }) => {
  const {
    state,
    allVocab,
    builtinVocabCount,
    customVocabCount,
    allDailySentences,
    allBiliVideos,
    deadVideoSet,
    todayStats,
  } = store;
  const [activityTab, setActivityTab] = useState<'history' | 'forecast'>('history');
  const [selectedPoint, setSelectedPoint] = useState<number>(3);

  // P1 #5 Fix: Sample-gated & honestly labeled retention prediction model
  const retentionModel = useMemo(() => {
    let totalKnow = 0;
    let totalFuzzy = 0;
    let totalForgot = 0;
    for (const rec of Object.values(state.wordStats)) {
      totalKnow += rec.know;
      totalFuzzy += rec.fuzzy;
      totalForgot += rec.forgot;
    }
    const totalAns = totalKnow + totalFuzzy + totalForgot;
    const hasEnoughData = totalAns >= MIN_RETENTION_SAMPLES;
    const acc = totalAns > 0 ? (totalKnow + totalFuzzy * 0.45) / totalAns : 0;
    const accPct = Math.round(acc * 100);

    const strength = 0.55 + acc * 0.42;
    const decayRates = [0, 0.06, 0.12, 0.19, 0.27, 0.36, 0.44, 0.53, 0.62];
    const predicted = decayRates.map((d, i) => {
      if (i === 0) return 100;
      const val = Math.round(100 * Math.exp(-d * (1.35 - strength)));
      return Math.max(EBBINGHAUS_BASE[i] + 4, Math.min(96, val));
    });

    return { totalAns, hasEnoughData, accPct, predicted };
  }, [state.wordStats]);

  // 14-day history data
  const last14Days = useMemo(() => {
    const arr = [];
    for (let i = -13; i <= 0; i++) {
      const key = getDateOffsetKey(i);
      const log = state.dailyLog[key];
      const newC = log?.newCount || 0;
      const revC = log?.reviewCount || 0;
      const vidC = log?.videosWatched?.length || 0;
      arr.push({
        date: key,
        shortLabel: key.slice(5).replace('-', '/'),
        newCount: newC,
        reviewCount: revC,
        total: newC + revC,
        videoCount: vidC,
      });
    }
    return arr;
  }, [state.dailyLog]);

  // 7-day future review pressure forecast
  const next7Forecast = useMemo(() => {
    const hardCount = state.hard.length;
    const avgDailyNew = state.settings.dailyNew;
    const weights = [1.0, 0.85, 0.78, 0.92, 0.74, 0.68, 0.82];
    return weights.map((w, idx) => {
      const key = getDateOffsetKey(idx + 1);
      const baseReview = Math.min(
        state.settings.dailyReview > 999 ? 60 : state.settings.dailyReview,
        Math.round(hardCount * w + avgDailyNew * (idx < 2 ? 0.55 : 0.35))
      );
      return {
        date: key,
        shortLabel: key.slice(5).replace('-', '/'),
        review: baseReview,
        newWords: avgDailyNew,
        total: baseReview + avgDailyNew,
      };
    });
  }, [state.hard.length, state.settings.dailyNew, state.settings.dailyReview]);

  // Current Month Calendar
  const calendarData = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = getTodayKey();

    const cells: Array<{
      day: number | null;
      key: string;
      hasWord: boolean;
      hasVideos: boolean;
      isToday: boolean;
    }> = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, key: `pad-${i}`, hasWord: false, hasVideos: false, isToday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const log = state.dailyLog[key];
      const hasWord = Boolean(log && log.newCount + log.reviewCount > 0);
      const hasVideos = Boolean(
        log && (log.videosWatched?.length || 0) >= state.settings.dailyVideoTarget
      );
      cells.push({
        day: d,
        key,
        hasWord,
        hasVideos,
        isToday: key === todayKey,
      });
    }
    return { year, month: month + 1, cells };
  }, [state.dailyLog, state.settings.dailyVideoTarget]);

  const aliveVideos = allBiliVideos.filter((v) => !deadVideoSet.has(v.bvid));
  const yishuaiVideos = aliveVideos.filter((v) => v.creator === 'yishuai');
  const xiaoyuVideos = aliveVideos.filter((v) => v.creator === 'xiaoyu');
  const yishuaiDone = yishuaiVideos.filter(
    (v) => state.videoProgress[v.bvid]?.completed
  ).length;
  const xiaoyuDone = xiaoyuVideos.filter(
    (v) => state.videoProgress[v.bvid]?.completed
  ).length;

  // SVG Geometry for Forgetting Curve
  const svgW = 540;
  const svgH = 200;
  const padL = 36;
  const padR = 18;
  const padT = 16;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toX = (i: number) => padL + (i / (CURVE_LABELS.length - 1)) * plotW;
  const toY = (val: number) => padT + ((100 - val) / 100) * plotH;

  const makeSmoothPath = (vals: number[]) =>
    vals
      .map((v, i) => {
        const x = toX(i);
        const y = toY(v);
        if (i === 0) return `M ${x} ${y}`;
        const prevX = toX(i - 1);
        const prevY = toY(vals[i - 1]);
        const cx = (prevX + x) / 2;
        return `C ${cx} ${prevY}, ${cx} ${y}, ${x} ${y}`;
      })
      .join(' ');

  const userPath = makeSmoothPath(retentionModel.predicted);
  const ebbPath = makeSmoothPath(EBBINGHAUS_BASE);
  const areaPath = `${userPath} L ${toX(retentionModel.predicted.length - 1)} ${padT + plotH} L ${toX(0)} ${padT + plotH} Z`;

  // Bar Chart Y-axis nice max & ticks (P2 Fix: clear Y-axis ticks & gridlines)
  const rawMax = useMemo(() => {
    if (activityTab === 'history') {
      return Math.max(20, ...last14Days.map((d) => d.total));
    }
    return Math.max(20, ...next7Forecast.map((d) => d.total));
  }, [activityTab, last14Days, next7Forecast]);

  const niceMax = Math.ceil(rawMax / 10) * 10;
  const yTicks = [niceMax, Math.round(niceMax / 2), 0];

  const masteredCount = state.mastered.length;
  const hardCount = state.hard.length;
  const consolidatingCount = Math.max(
    0,
    state.done.filter((k) => !state.mastered.includes(k) && !state.hard.includes(k)).length
  );
  const passedTotalCount = useMemo(
    () => new Set([...state.done, ...state.mastered]).size,
    [state.done, state.mastered]
  );
  const untouchedCount = Math.max(
    0,
    allVocab.length - masteredCount - hardCount - consolidatingCount
  );
  const totalAllVideosDone =
    todayStats.totalVideosCompleted +
    state.courseVideosCompleted.length +
    state.hwVideosCompleted.length;
  const totalAllVideosCatalog =
    aliveVideos.length + ALL_COURSE_LESSONS.length + HOMEWORK_VIDEOS.length;
  const last7VideoCount = useMemo(
    () => last14Days.slice(-7).reduce((sum, d) => sum + d.videoCount, 0),
    [last14Days]
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="pt-1">
        <h1 className="text-lg font-bold text-[#1F2329] dark:text-white">
          学习统计与抗遗忘分析
        </h1>
        <p className="text-xs text-[#8F959E]">
          真实记录你的单词、语法与全部视频听读轨迹 · 保持率仅在样本充足后启用预测模型
        </p>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8F959E]">
            <Flame className="h-3.5 w-3.5 text-momo-500" />
            连续打卡
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#1F2329] dark:text-white">
            {todayStats.streakDays}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">天</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#8F959E]">
            累计活跃 {todayStats.totalStudyDays} 天
          </div>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8F959E]">
            <CheckCircle2 className="h-3.5 w-3.5 text-momo-500" />
            已掌握词汇
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-momo-600 dark:text-momo-400">
            {masteredCount}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">
              /{allVocab.length}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#8F959E]">
            累计已过关 <strong className="text-[#1F2329] dark:text-white">{passedTotalCount}</strong> 词（连认 {state.settings.masteryThreshold} 次晋级）
          </div>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8F959E]">
            <Activity className="h-3.5 w-3.5 text-amber-500" />
            错题攻坚
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#1F2329] dark:text-white">
            {hardCount}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">词</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#8F959E]">
            不含主动收藏的自建词
          </div>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8F959E]">
            <Tv className="h-3.5 w-3.5 text-sky-500" />
            累计视频打卡
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#1F2329] dark:text-white">
            {totalAllVideosDone}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">
              /{totalAllVideosCatalog}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#8F959E]">
            近7天 {last7VideoCount} 节（含B站/系统课/每日一句）
          </div>
        </div>
      </div>

      {/* Main 2-Column Charts Grid on Desktop / Y700 Landscape */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* ==================== CHART 1: HONEST SAMPLE-GATED FORGETTING CURVE ==================== */}
        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#1F2329] dark:text-white">
                <TrendingUp className="h-4 w-4 text-momo-500" />
                遗忘曲线（预测模型）
              </h2>
              <p className="text-[11px] text-[#8F959E]">
                {retentionModel.hasEnoughData
                  ? `基于你已记录的 ${retentionModel.totalAns} 次作答（综合正确率 ${retentionModel.accPct}%）估算`
                  : `样本积累中：已完成 ${retentionModel.totalAns} / ${MIN_RETENTION_SAMPLES} 次作答`}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              {retentionModel.hasEnoughData && (
                <span className="flex items-center gap-1 text-momo-600 dark:text-momo-400 font-medium">
                  <span className="h-2 w-2 rounded-full bg-momo-500" />
                  预测保持率
                </span>
              )}
              <span className="flex items-center gap-1 text-[#9AA3AE]">
                <span className="h-0.5 w-3 border-t-2 border-dashed border-[#B0B7C3]" />
                艾宾浩斯基准
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto no-scrollbar">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[300px] h-auto select-none">
              <defs>
                <linearGradient id="momoCurveFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#16B586" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#16B586" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines + Y-Axis Percentage Ticks */}
              {[0, 25, 50, 75, 100].map((v) => (
                <g key={v}>
                  <line
                    x1={padL}
                    y1={toY(v)}
                    x2={svgW - padR}
                    y2={toY(v)}
                    stroke="currentColor"
                    className="text-[#EFF2F5] dark:text-[#262D37]"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={toY(v) + 3.5}
                    textAnchor="end"
                    className="fill-[#9AA3AE] text-[10px]"
                  >
                    {v}%
                  </text>
                </g>
              ))}

              {/* Ebbinghaus Baseline Dashed Curve */}
              <path
                d={ebbPath}
                fill="none"
                stroke="#B8C0CC"
                strokeWidth="1.8"
                strokeDasharray="4 4"
              />

              {/* Personalized Predicted Curve ONLY when sample threshold met */}
              {retentionModel.hasEnoughData && (
                <>
                  <path d={areaPath} fill="url(#momoCurveFill)" />
                  <path
                    d={userPath}
                    fill="none"
                    stroke="#16B586"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </>
              )}

              {/* Interactive Nodes & X Labels */}
              {CURVE_LABELS.map((label, i) => {
                const x = toX(i);
                const val = retentionModel.hasEnoughData
                  ? retentionModel.predicted[i]
                  : EBBINGHAUS_BASE[i];
                const y = toY(val);
                const active = selectedPoint === i;
                return (
                  <g
                    key={label}
                    onClick={() => setSelectedPoint(i)}
                    className="cursor-pointer"
                  >
                    {active && (
                      <line
                        x1={x}
                        y1={padT}
                        x2={x}
                        y2={padT + plotH}
                        stroke={retentionModel.hasEnoughData ? '#16B586' : '#9AA3AE'}
                        strokeOpacity="0.35"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={active ? 5 : 3.2}
                      fill={
                        active
                          ? retentionModel.hasEnoughData
                            ? '#16B586'
                            : '#646A73'
                          : '#FFFFFF'
                      }
                      stroke={retentionModel.hasEnoughData ? '#16B586' : '#9AA3AE'}
                      strokeWidth="2"
                    />
                    <text
                      x={x}
                      y={svgH - 8}
                      textAnchor="middle"
                      className={`text-[10px] ${
                        active ? 'fill-momo-600 font-bold' : 'fill-[#8F959E]'
                      }`}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {retentionModel.hasEnoughData ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F9FA] px-3.5 py-2.5 text-xs dark:bg-[#14181D]">
              <span className="text-[#646A73] dark:text-[#9AA3AE]">
                间隔 <strong className="text-[#1F2329] dark:text-white">{CURVE_LABELS[selectedPoint]}</strong> 后：
              </span>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="font-bold text-momo-600 dark:text-momo-400">
                  预测保持率 {retentionModel.predicted[selectedPoint]}%
                </span>
                <span className="text-[#9AA3AE]">
                  常规遗忘 {EBBINGHAUS_BASE[selectedPoint]}%
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                样本不足暂不展示个人保持率（当前 {retentionModel.totalAns}/{MIN_RETENTION_SAMPLES} 次作答），避免小样本虚高。完成至少 {MIN_RETENTION_SAMPLES} 次背词作答后自动生成个人预测曲线。
              </span>
            </div>
          )}
        </div>

        {/* ==================== CHART 2: STUDY ACTIVITY & FORECAST WITH Y-AXIS TICKS ==================== */}
        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
              学习情况统计（单位：词）
            </h2>
            <div className="flex rounded-lg bg-[#F2F4F7] p-0.5 dark:bg-[#14181D]">
              <button
                type="button"
                onClick={() => setActivityTab('history')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  activityTab === 'history'
                    ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                    : 'text-[#646A73] dark:text-[#9AA3AE]'
                }`}
              >
                近14天记录
              </button>
              <button
                type="button"
                onClick={() => setActivityTab('forecast')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  activityTab === 'forecast'
                    ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                    : 'text-[#646A73] dark:text-[#9AA3AE]'
                }`}
              >
                未来7天预测
              </button>
            </div>
          </div>

          {/* Y-Axis + Gridlines + Bars */}
          <div className="flex gap-2">
            {/* Numeric Y-axis Ticks */}
            <div className="flex h-36 flex-col justify-between pb-5 pt-2 text-right text-[10px] font-medium tabular-nums text-[#9AA3AE] w-7 shrink-0">
              {yTicks.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>

            {/* Plot Area with horizontal reference lines */}
            <div className="relative flex-1 min-w-0">
              <div className="pointer-events-none absolute inset-x-0 top-2 bottom-5 flex flex-col justify-between">
                {yTicks.map((tick) => (
                  <div
                    key={tick}
                    className="w-full border-t border-dashed border-[#E8ECEF] dark:border-[#262D37]"
                  />
                ))}
              </div>

              {activityTab === 'history' ? (
                <div className="relative flex items-end justify-between gap-1 h-36 pt-2">
                  {last14Days.map((d) => {
                    const newH = Math.round((d.newCount / niceMax) * 100);
                    const revH = Math.round((d.reviewCount / niceMax) * 100);
                    return (
                      <div
                        key={d.date}
                        className="flex flex-1 flex-col items-center gap-1 h-full justify-end"
                        title={`${d.date}: 新学 ${d.newCount} · 复习 ${d.reviewCount} · 视频 ${d.videoCount}`}
                      >
                        <div className="relative flex w-full max-w-[18px] flex-col justify-end rounded-t-md overflow-hidden bg-[#F2F4F7]/70 dark:bg-[#222831]/70 h-[108px]">
                          {d.videoCount > 0 && (
                            <span
                              className="mx-auto mb-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500"
                              title={`当日观看 ${d.videoCount} 个视频`}
                            />
                          )}
                          {revH > 0 && (
                            <div
                              className="w-full bg-momo-300 dark:bg-momo-700"
                              style={{ height: `${Math.min(100, revH)}%` }}
                            />
                          )}
                          {newH > 0 && (
                            <div
                              className="w-full bg-momo-500"
                              style={{ height: `${Math.min(100 - revH, newH)}%` }}
                            />
                          )}
                        </div>
                        <span className="text-[9px] text-[#9AA3AE] tabular-nums">
                          {d.shortLabel.slice(3)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="relative flex items-end justify-between gap-2 h-36 pt-2">
                  {next7Forecast.map((d) => {
                    const newH = Math.round((d.newWords / niceMax) * 100);
                    const revH = Math.round((d.review / niceMax) * 100);
                    return (
                      <div
                        key={d.date}
                        className="flex flex-1 flex-col items-center gap-1 h-full justify-end"
                      >
                        <div className="relative flex w-full max-w-[28px] flex-col justify-end rounded-t-md overflow-hidden bg-[#F2F4F7]/70 dark:bg-[#222831]/70 h-[108px]">
                          <div
                            className="w-full bg-amber-400/90"
                            style={{ height: `${Math.min(100, revH)}%` }}
                          />
                          <div
                            className="w-full bg-momo-500"
                            style={{ height: `${Math.min(100 - revH, newH)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[#9AA3AE] tabular-nums">
                          {d.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#8F959E]">
            {activityTab === 'history' ? (
              <>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-momo-500" /> 新学单词
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-momo-300 dark:bg-momo-700" /> 复习单词
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-500" /> 视频听读打卡（B站/系统课/每日一句，近7天 {last7VideoCount} 节）
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-momo-500" /> 计划新词 ({state.settings.dailyNew})
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> 预计到期复习
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ==================== CHART 3: MEMORY PERSISTENCE & CALENDAR ==================== */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex flex-wrap items-baseline justify-between gap-1 mb-3">
            <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
              记忆持久度分布
            </h2>
            <span className="text-[11px] text-[#8F959E]">
              内置 {builtinVocabCount.toLocaleString()} 词
              {customVocabCount > 0 ? ` + 自建 ${customVocabCount} 词` : ''}
            </span>
          </div>
          <div className="space-y-3">
            {[
              { label: '已掌握（长期记忆）', val: masteredCount, color: 'bg-momo-500' },
              { label: '巩固中（中期记忆）', val: consolidatingCount, color: 'bg-momo-300' },
              { label: '错题攻坚（高频复习）', val: hardCount, color: 'bg-amber-400' },
              { label: '未学新词', val: untouchedCount, color: 'bg-[#DFE4EA] dark:bg-[#323A46]' },
            ].map((row) => {
              const pctText = formatPct(row.val, allVocab.length);
              const widthPct = pctBarWidth(row.val, allVocab.length);
              return (
                <div key={row.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-[#646A73] dark:text-[#9AA3AE]">{row.label}</span>
                    <span className="font-semibold tabular-nums text-[#1F2329] dark:text-white">
                      {row.val} ({pctText})
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F4F7] dark:bg-[#232A34]">
                    <div
                      className={`h-full rounded-full transition-all ${row.color}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3-Stage Mastery Definition Callout (Explains 已过关 vs 巩固中 vs 已掌握 clearly!) */}
          <div className="mt-4 rounded-xl border border-momo-100 bg-[#F6FBF9] p-3 text-[11px] leading-relaxed text-[#4A6B60] space-y-1 dark:border-momo-900/50 dark:bg-[#141F1C] dark:text-[#86C7B3]">
            <div className="font-bold text-momo-700 dark:text-momo-300">
              三级记忆状态说明（为什么「已过关」和「已掌握」不同？）
            </div>
            <div>
              • <strong>已过关（累计 {passedTotalCount} 词）</strong>：至少答对或点「认识」1 次，即计入今日学习进度；
            </div>
            <div>
              • <strong>巩固中（{consolidatingCount} 词）</strong>：已过关但连续认出不足 {state.settings.masteryThreshold} 次，系统按抗遗忘间隔继续巩固；
            </div>
            <div>
              • <strong>已掌握（{masteredCount} 词）</strong>：连续认出满 {state.settings.masteryThreshold} 次或手动点「熟知」，进入长期记忆不再推送。
            </div>
          </div>

          <div className="mt-4 border-t border-[#F0F2F5] pt-3.5 dark:border-[#28303A] space-y-2">
            <div className="text-xs font-bold text-[#1F2329] dark:text-white">
              语法、模考与全部视频课进度
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-momo-600 dark:text-momo-400 font-medium">每日随机短句精读</span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                已学 {state.sentenceDone.length} / {allDailySentences.length} 句 · 收藏 {state.sentenceBookmarked.length}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-rose-600 dark:text-rose-400 font-medium">TOPIK 全真模拟考场</span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                已考 {Object.keys(state.examHistory).length} / {ALL_TOPIK_EXAMS.length} 套 · 错题 {state.examWrongIds.length}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-violet-600 dark:text-violet-400 font-medium">完整韩语语法课程</span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                已掌握 {state.grammarCompleted.length} / {ALL_GRAMMAR_LESSONS.length} 讲
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                系统 {COURSE_CHAPTERS.length} 章精讲课
              </span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                {state.courseVideosCompleted.length} / {ALL_COURSE_LESSONS.length} 节
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-600 dark:text-amber-400 font-medium">每日一句韩语</span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                {state.hwVideosCompleted.length} / {HOMEWORK_VIDEOS.length} 课
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-momo-600 dark:text-momo-400 font-medium">B站 · 韩国人艺率</span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                {yishuaiDone} / {yishuaiVideos.length}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-sky-600 dark:text-sky-400 font-medium">B站 · 小鱼03Y0</span>
              <span className="tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                {xiaoyuDone} / {xiaoyuVideos.length}
              </span>
            </div>
          </div>
        </div>

        {/* Monthly Check-In Calendar */}
        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#1F2329] dark:text-white">
              <CalendarDays className="h-4 w-4 text-momo-500" />
              {calendarData.year}年{calendarData.month}月 打卡日历
            </h2>
            <span className="text-[11px] text-[#8F959E]">
              累计 {todayStats.totalStudyDays} 天
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#9AA3AE] mb-1.5">
            {['日', '一', '二', '三', '四', '五', '六'].map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarData.cells.map((c) => {
              if (!c.day) return <div key={c.key} className="h-8" />;
              const both = c.hasWord && c.hasVideos;
              const either = c.hasWord || c.hasVideos;
              return (
                <div
                  key={c.key}
                  className={`relative flex h-8 items-center justify-center rounded-lg text-xs font-medium tabular-nums transition ${
                    both
                      ? 'bg-momo-500 text-white font-bold shadow-sm'
                      : either
                      ? 'bg-momo-100 text-momo-800 dark:bg-momo-900/50 dark:text-momo-200'
                      : c.isToday
                      ? 'border border-momo-500 text-momo-600 font-bold dark:text-momo-400'
                      : 'text-[#646A73] dark:text-[#9AA3AE]'
                  }`}
                >
                  {c.day}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between text-[10px] text-[#8F959E]">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-momo-100 dark:bg-momo-900" />
              单词或视频打卡
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-momo-500" />
              单词+4视频双达标
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
